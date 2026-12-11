const pool = require("../db/pool");

function fail(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

async function list() {
  const { rows } = await pool.query(
    `SELECT a.id, a.name, a.price, a.menu_category,
            COUNT(r.id)::int AS item_count,
            COUNT(r.id) FILTER (WHERE i.unit_price IS NULL)::int AS missing_count,
            SUM(r.qty * i.unit_price) AS hpp_raw
     FROM addons a
     LEFT JOIN recipe_items r ON r.addon_id = a.id
     LEFT JOIN ingredients i ON i.id = r.ingredient_id
     WHERE a.is_active = TRUE
     GROUP BY a.id
     ORDER BY a.name`,
  );
  return rows.map((r) => {
    const complete = r.item_count > 0 && r.missing_count === 0;
    return {
      id: r.id,
      name: r.name,
      price: r.price,
      category: "Add-on",
      menu_category: r.menu_category,
      recipe_status: complete ? "LENGKAP" : "BELUM LENGKAP",
      hpp: complete ? Math.round(Number(r.hpp_raw) * 100) / 100 : null,
    };
  });
}

async function getOne(addonId) {
  const { rows } = await pool.query(
    `SELECT id, name, price, menu_category
     FROM addons
     WHERE id = $1 AND is_active = TRUE`,
    [addonId],
  );
  const addon = rows[0];
  if (!addon) return null;

  const recipe = await pool.query(
    `SELECT r.ingredient_id, i.name, i.unit, r.qty, i.unit_price
     FROM recipe_items r
     JOIN ingredients i ON i.id = r.ingredient_id
     WHERE r.addon_id = $1
     ORDER BY i.name`,
    [addonId],
  );
  return {
    ...addon,
    category: "Add-on",
    recipe: recipe.rows.map((item) => ({
      ...item,
      qty: Number(item.qty),
      unit_price: item.unit_price === null ? null : Number(item.unit_price),
    })),
  };
}

async function save(addonId, { name, price, menu_category, recipe }) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const category = await client.query(
      "SELECT 1 FROM menus WHERE category = $1 AND is_active = TRUE LIMIT 1",
      [menu_category],
    );
    if (!category.rows[0])
      throw fail(400, "Pilih kategori yang sudah digunakan oleh menu aktif");

    let targetId = addonId;
    if (addonId === null) {
      const { rows } = await client.query(
        `INSERT INTO addons (name, price, menu_category)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [name, price, menu_category],
      );
      targetId = rows[0].id;
    } else {
      const updated = await client.query(
        `UPDATE addons
         SET name = $2, price = $3, menu_category = $4
         WHERE id = $1 AND is_active = TRUE
         RETURNING id`,
        [addonId, name, price, menu_category],
      );
      if (!updated.rows[0]) throw fail(404, "Add-on tidak ditemukan");
      await client.query("DELETE FROM recipe_items WHERE addon_id = $1", [
        addonId,
      ]);
    }

    for (const r of recipe) {
      await client.query(
        `INSERT INTO recipe_items (addon_id, ingredient_id, qty, role)
         VALUES ($1, $2, $3, 'tambahan')`,
        [targetId, r.ingredient_id, r.qty],
      );
    }
    await client.query("COMMIT");
    return targetId;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

async function setRecipe(addonId, recipe) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const addon = await client.query("SELECT id FROM addons WHERE id = $1", [
      addonId,
    ]);
    if (!addon.rows[0]) throw fail(404, "Tambahan tidak ditemukan");

    await client.query("DELETE FROM recipe_items WHERE addon_id = $1", [
      addonId,
    ]);
    for (const item of recipe) {
      await client.query(
        `INSERT INTO recipe_items (addon_id, ingredient_id, qty, role)
         VALUES ($1, $2, $3, 'tambahan')`,
        [addonId, item.ingredient_id, item.qty],
      );
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { list, getOne, save, setRecipe };