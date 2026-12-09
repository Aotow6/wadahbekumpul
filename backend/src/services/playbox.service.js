const pool = require('../db/pool');
const { fail } = require('../utils/http');

const COLS = `id, code, occurred_at, duration_hours, rate_per_hour, amount, payment_method, status`;

async function create(user, { duration_hours, payment_method, occurred_at = null }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const sh = await client.query(
      'SELECT id FROM shifts WHERE staff_id = $1 AND ended_at IS NULL',
      [user.id]
    );
    // Staff wajib punya shift berjalan; admin boleh mencatat tanpa shift (shift_id kosong)
    if (user.role !== 'admin' && !sh.rows[0]) throw fail(409, 'Mulai shift dulu sebelum mencatat sewa PlayBox');

    const rate = await client.query(
      "SELECT value FROM settings WHERE key = 'playbox_rate_per_hour'"
    );
    if (!rate.rows[0]) throw fail(500, 'Tarif PlayBox belum diatur');

    await client.query("SELECT pg_advisory_xact_lock(hashtext('playbox_code'))");
    const cnt = await client.query('SELECT COUNT(*)::int AS n FROM playbox_rentals');
    const code = `PB-${String(cnt.rows[0].n + 1).padStart(4, '0')}`;

    const { rows } = await client.query(
      `INSERT INTO playbox_rentals
         (code, staff_id, shift_id, occurred_at, duration_hours, rate_per_hour, payment_method)
       VALUES ($1, $2, $3, COALESCE($4, now()), $5, $6, $7)
       RETURNING ${COLS}`,
      [code, user.id, sh.rows[0] ? sh.rows[0].id : null, occurred_at, duration_hours,
       Number(rate.rows[0].value), payment_method]
    );
    await client.query('COMMIT');
    return rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function list(user, { date = null }) {
  const staffId = user.role === 'admin' ? null : user.id;
  const { rows } = await pool.query(
    `SELECT p.id, p.code, p.occurred_at, p.duration_hours, p.rate_per_hour, p.amount,
            p.payment_method, p.status, p.cancel_reason, s.name AS staff_name
     FROM playbox_rentals p
     JOIN staff s ON s.id = p.staff_id
     WHERE (p.occurred_at AT TIME ZONE 'Asia/Makassar')::date
             = COALESCE($1::date, (now() AT TIME ZONE 'Asia/Makassar')::date)
       AND ($2::int IS NULL OR p.staff_id = $2)
     ORDER BY p.occurred_at DESC`,
    [date, staffId]
  );
  return rows;
}

async function cancel(id, reason) {
  const { rows } = await pool.query(
    `UPDATE playbox_rentals SET status = 'BATAL', cancel_reason = $2
     WHERE id = $1 AND status = 'SELESAI'
     RETURNING id, code, status, cancel_reason`,
    [id, reason]
  );
  if (rows[0]) return rows[0];

  const exists = await pool.query('SELECT 1 FROM playbox_rentals WHERE id = $1', [id]);
  throw exists.rows[0] ? fail(409, 'Sewa sudah dibatalkan') : fail(404, 'Sewa tidak ditemukan');
}

module.exports = { create, list, cancel };