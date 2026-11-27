const pool = require('../db/pool');

async function list() {
  const { rows } = await pool.query(
    `SELECT id, name, unit, purchase_price, pack_size, unit_price, data_status
     FROM ingredients
     WHERE is_active = TRUE
     ORDER BY name`
  );
  return rows;
}

async function create({ name, unit, purchase_price = null, pack_size = null }) {
  const { rows } = await pool.query(
    `INSERT INTO ingredients (name, unit, purchase_price, pack_size)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, unit, purchase_price, pack_size, unit_price, data_status`,
    [name, unit, purchase_price, pack_size]
  );
  return rows[0];
}

module.exports = { list, create };