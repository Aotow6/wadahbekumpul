const bcrypt = require('bcryptjs');
const pool = require('../db/pool');
const { fail } = require('../utils/http');
const { buildSet } = require('../utils/sql');

const COLS = 'id, name, role, shift_label, is_active';

async function getActiveStaff() {
  const { rows } = await pool.query(
    `SELECT id, name, role, shift_label FROM staff
     WHERE is_active = TRUE ORDER BY role ASC, name`
  );
  return rows;
}

async function listAll() {
  // tx_count = jumlah transaksi SELESAI atas nama staff (untuk kolom "Transaksi" di Kelola Staff)
  const { rows } = await pool.query(
    `SELECT s.id, s.name, s.role, s.shift_label, s.is_active,
            COUNT(t.id) FILTER (WHERE t.status = 'SELESAI')::int AS tx_count
     FROM staff s
     LEFT JOIN transactions t ON t.staff_id = s.id
     GROUP BY s.id
     ORDER BY s.is_active DESC, s.role ASC, s.name`
  );
  return rows;
}

async function create({ name, role, shift_label = null, pin }) {
  const hash = await bcrypt.hash(pin, 10);
  const { rows } = await pool.query(
    `INSERT INTO staff (name, role, shift_label, pin_hash)
     VALUES ($1, $2, $3, $4) RETURNING ${COLS}`,
    [name, role, shift_label, hash]
  );
  return rows[0];
}

async function update(user, id, data) {
  if (data.is_active === false && Number(id) === user.id) {
    throw fail(400, 'Tidak bisa menonaktifkan akun sendiri');
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { sql, values } = buildSet(data);
    const { rows } = await client.query(
      `UPDATE staff SET ${sql} WHERE id = $1 RETURNING ${COLS}`,
      [id, ...values]
    );
    if (!rows[0]) throw fail(404, 'Staff tidak ditemukan');
    if (data.is_active === false) {
      await client.query(
        'UPDATE shifts SET ended_at = now() WHERE staff_id = $1 AND ended_at IS NULL',
        [id]
      );
    }
    await client.query('COMMIT');
    return rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function setPin(id, pin) {
  const hash = await bcrypt.hash(pin, 10);
  const r = await pool.query('UPDATE staff SET pin_hash = $1 WHERE id = $2', [hash, id]);
  if (r.rowCount === 0) throw fail(404, 'Staff tidak ditemukan');
}

module.exports = { getActiveStaff, listAll, create, update, setPin };