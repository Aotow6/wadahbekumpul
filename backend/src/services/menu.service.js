const pool = require('../db/pool');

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

module.exports = { list, create };