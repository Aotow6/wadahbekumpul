const pool = require('../db/pool');
const { fail } = require('../utils/http');
const { buildSet } = require('../utils/sql');

const toNum = (v) => (v === null ? null : Number(v));

async function list() {
  const { rows } = await pool.query(
    `SELECT c.menu_id AS id, c.name, c.category, c.price, m.is_cup,
            c.recipe_status, c.hpp, c.margin_rp, c.margin_pct
     FROM v_menu_costing c
     JOIN menus m ON m.id = c.menu_id
     WHERE m.is_active = TRUE
     ORDER BY c.name`
  );
  return rows.map((r) => ({
    ...r,
    hpp: toNum(r.hpp),
    margin_rp: toNum(r.margin_rp),
    margin_pct: toNum(r.margin_pct),
  }));
}

async function getOne(id) {
  const { rows } = await pool.query(
    `SELECT c.menu_id AS id, c.name, c.category, c.price, m.is_cup, m.is_active,
            c.recipe_status, c.hpp, c.margin_rp, c.margin_pct
     FROM v_menu_costing c JOIN menus m ON m.id = c.menu_id
     WHERE c.menu_id = $1`,
    [id]
  );
  const r = rows[0];
  if (!r) return null;

  const rec = await pool.query(
    `SELECT r.ingredient_id, i.name, i.unit, r.qty, r.role, i.unit_price
     FROM recipe_items r JOIN ingredients i ON i.id = r.ingredient_id
     WHERE r.menu_id = $1 ORDER BY i.name`,
    [id]
  );
  return {
    ...r,
    hpp: toNum(r.hpp),
    margin_rp: toNum(r.margin_rp),
    margin_pct: toNum(r.margin_pct),
    recipe: rec.rows.map((x) => ({
      ...x, qty: Number(x.qty), unit_price: toNum(x.unit_price),
    })),
  };
}

async function create({ name, category, price, is_cup, recipe }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO menus (name, category, price, is_cup)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [name, category, price, is_cup]
    );
    const menuId = rows[0].id;

    for (const r of recipe) {
      await client.query(
        `INSERT INTO recipe_items (menu_id, ingredient_id, qty, role)
         VALUES ($1, $2, $3, $4)`,
        [menuId, r.ingredient_id, r.qty, r.role]
      );
    }
    await client.query('COMMIT');
    return menuId;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function update(id, { recipe, ...fields }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const exists = await client.query('SELECT id FROM menus WHERE id = $1 FOR UPDATE', [id]);
    if (!exists.rows[0]) throw fail(404, 'Menu tidak ditemukan');

    if (Object.keys(fields).length > 0) {
      const { sql, values } = buildSet(fields);
      await client.query(
        `UPDATE menus SET ${sql}, updated_at = now() WHERE id = $1`,
        [id, ...values]
      );
    }
    if (recipe) {
      await client.query('DELETE FROM recipe_items WHERE menu_id = $1', [id]);
      for (const r of recipe) {
        await client.query(
          `INSERT INTO recipe_items (menu_id, ingredient_id, qty, role)
           VALUES ($1, $2, $3, $4)`,
          [id, r.ingredient_id, r.qty, r.role]
        );
      }
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { list, getOne, create, update };
