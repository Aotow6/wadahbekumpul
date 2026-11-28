const pool = require('../db/pool');
const { fail } = require('../utils/http');

async function categories() {
  const { rows } = await pool.query(
    'SELECT id, name, in_hpp FROM expense_categories ORDER BY id'
  );
  return rows;
}

async function create(user, { description, amount, category_id, payment_method = null, spent_at = null }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const sh = await client.query(
      'SELECT id FROM shifts WHERE staff_id = $1 AND ended_at IS NULL',
      [user.id]
    );
    if (user.role !== 'admin' && !sh.rows[0]) {
      throw fail(409, 'Mulai shift dulu sebelum mencatat pengeluaran');
    }

    await client.query("SELECT pg_advisory_xact_lock(hashtext('expense_code'))");
    const cnt = await client.query('SELECT COUNT(*)::int AS n FROM expenses');
    const code = `EXP-${String(cnt.rows[0].n + 1).padStart(4, '0')}`;

    const { rows } = await client.query(
      `INSERT INTO expenses
         (code, staff_id, shift_id, spent_at, description, amount, category_id, payment_method)
       VALUES ($1, $2, $3, COALESCE($4, now()), $5, $6, $7, $8)
       RETURNING id, code, spent_at, description, amount, category_id, payment_method`,
      [code, user.id, sh.rows[0] ? sh.rows[0].id : null, spent_at,
       description, amount, category_id, payment_method]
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
    `SELECT e.id, e.code, e.spent_at, e.description, e.amount, e.payment_method,
            c.name AS category, c.in_hpp, s.name AS staff_name
     FROM expenses e
     JOIN expense_categories c ON c.id = e.category_id
     JOIN staff s ON s.id = e.staff_id
     WHERE (e.spent_at AT TIME ZONE 'Asia/Makassar')::date
             = COALESCE($1::date, (now() AT TIME ZONE 'Asia/Makassar')::date)
       AND ($2::int IS NULL OR e.staff_id = $2)
     ORDER BY e.spent_at DESC`,
    [date, staffId]
  );
  return rows;
}

module.exports = { categories, create, list };