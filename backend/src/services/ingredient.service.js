const pool = require('../db/pool');
const { buildSet } = require('../utils/sql');

const COLS = 'id, name, unit, purchase_price, pack_size, unit_price, is_active, data_status';

const fix = (r) => ({ ...r, unit_price: r.unit_price === null ? null : Number(r.unit_price) });

async function list() {
  const { rows } = await pool.query(
    `SELECT ${COLS} FROM ingredients WHERE is_active = TRUE ORDER BY name`
  );
  return rows.map(fix);
}

async function suggestions(query) {
  const { rows } = await pool.query(
    `SELECT id, name, unit, pack_size
     FROM ingredients
     WHERE is_active = TRUE AND name ILIKE $1
     ORDER BY CASE
       WHEN lower(name) = lower($2) THEN 0
       WHEN lower(name) LIKE lower($2) || '%' THEN 1
       ELSE 2
     END, name
     LIMIT 10`,
    [`%${query}%`, query]
  );
  return rows.map((row) => ({ ...row, pack_size: row.pack_size === null ? null : Number(row.pack_size) }));
}

async function create({ name, unit, purchase_price = null, pack_size = null }) {
  const { rows } = await pool.query(
    `INSERT INTO ingredients (name, unit, purchase_price, pack_size)
     VALUES ($1, $2, $3, $4)
     RETURNING ${COLS}`,
    [name, unit, purchase_price, pack_size]
  );
  return fix(rows[0]);
}

async function update(id, data) {
  const { sql, values } = buildSet(data);
  const { rows } = await pool.query(
    `UPDATE ingredients SET ${sql}, updated_at = now() WHERE id = $1
     RETURNING ${COLS}`,
    [id, ...values]
  );
  return rows[0] ? fix(rows[0]) : null;
}

module.exports = { list, suggestions, create, update };
