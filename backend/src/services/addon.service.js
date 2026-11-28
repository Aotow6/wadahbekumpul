const pool = require('../db/pool');

function fail(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

async function list() {
  const { rows } = await pool.query(
    `SELECT a.id, a.name, a.price,
            COUNT(r.id)::int AS item_count,
            COUNT(r.id) FILTER (WHERE i.unit_price IS NULL)::int AS missing_count,
            SUM(r.qty * i.unit_price) AS hpp_raw
     FROM addons a
     LEFT JOIN recipe_items r ON r.addon_id = a.id
     LEFT JOIN ingredients i ON i.id = r.ingredient_id
     WHERE a.is_active = TRUE
     GROUP BY a.id
     ORDER BY a.name`
  );
  return rows.map((r) => {
    const complete = r.item_count > 0 && r.missing_count === 0;
    return {
      id: r.id,
      name: r.name,
      price: r.price,
      recipe_status: complete ? 'LENGKAP' : 'BELUM LENGKAP',
      hpp: complete ? Math.round(Number(r.hpp_raw) * 100) / 100 : null,
    };
  });
}

async function setRecipe(addonId, recipe) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const a = await client.query('SELECT id FROM addons WHERE id = $1', [addonId]);
    if (!a.rows[0]) throw fail(404, 'Tambahan tidak ditemukan');

    await client.query('DELETE FROM recipe_items WHERE addon_id = $1', [addonId]);
    for (const r of recipe) {
      await client.query(
        `INSERT INTO recipe_items (addon_id, ingredient_id, qty, role)
         VALUES ($1, $2, $3, 'tambahan')`,
        [addonId, r.ingredient_id, r.qty]
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { list, setRecipe };