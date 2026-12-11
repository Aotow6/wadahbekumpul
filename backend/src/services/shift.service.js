const pool = require('../db/pool');

async function getCurrent(staffId) {
  const { rows } = await pool.query(
    `SELECT id, staff_id, shift_label, started_at
     FROM shifts WHERE staff_id = $1 AND ended_at IS NULL`,
    [staffId]
  );
  return rows[0] || null;
}

async function start(staffId, shiftLabel = null) {
  const { rows } = await pool.query(
    `INSERT INTO shifts (staff_id, shift_label) VALUES ($1, $2)
     RETURNING id, staff_id, shift_label, started_at`,
    [staffId, shiftLabel]
  );
  return rows[0];
}

async function end(staffId) {
  const { rows } = await pool.query(
    `UPDATE shifts SET ended_at = now()
     WHERE staff_id = $1 AND ended_at IS NULL
     RETURNING id, staff_id, shift_label, started_at, ended_at`,
    [staffId]
  );
  return rows[0] || null;
}

module.exports = { getCurrent, start, end };