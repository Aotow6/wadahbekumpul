const pool = require('../db/pool');

async function getActiveStaff() {
  const { rows } = await pool.query(
    `SELECT id, name, role, shift_label
     FROM staff
     WHERE is_active = TRUE
     ORDER BY role ASC, name`
  );
  return rows;
}

module.exports = { getActiveStaff };