const pool = require('../db/pool');
const { fail } = require('../utils/http');

async function getDay({ date = null }) {
  const { rows } = await pool.query(
    `WITH d AS (
       SELECT COALESCE($1::date, (now() AT TIME ZONE 'Asia/Makassar')::date) AS day
     )
     SELECT to_char(d.day, 'YYYY-MM-DD') AS date, m.method,
            COALESCE(s.system_amount, 0) AS system_amount,
            CASE WHEN m.method = 'Tunai' THEN (
              SELECT COALESCE(SUM(e.amount), 0)::int FROM expenses e
              WHERE e.payment_method = 'Tunai'
                AND e.status = 'AKTIF'
                AND (e.spent_at AT TIME ZONE 'Asia/Makassar')::date = d.day
            ) END AS cash_expenses,
            COALESCE((SELECT value::numeric FROM settings WHERE key = 'cash_diff_threshold_pct'), 0.02) AS threshold_pct,
            c.counted_amount, c.diff_amount, c.diff_pct, c.is_flagged, c.note, c.closed_at
     FROM d
     CROSS JOIN (VALUES ('Tunai'), ('QRIS')) AS m(method)
     LEFT JOIN v_daily_system_cash s ON s.day = d.day AND s.method = m.method
     LEFT JOIN cash_closings c ON c.closing_date = d.day AND c.method = m.method
     ORDER BY m.method DESC`,
    [date]
  );
  return rows.map((r) => ({
    ...r,
    threshold_pct: Number(r.threshold_pct),
    diff_pct: r.diff_pct === null ? null : Number(r.diff_pct),
  }));
}

async function history({ from = null, to = null }) {
  const { rows } = await pool.query(
    `SELECT to_char(c.closing_date, 'YYYY-MM-DD') AS date, c.method,
            c.system_amount, c.counted_amount, c.diff_amount, c.diff_pct, c.is_flagged,
            c.threshold_pct, c.note, c.closed_at, s.name AS closed_by_name
     FROM cash_closings c
     JOIN staff s ON s.id = c.closed_by
     WHERE c.closing_date BETWEEN COALESCE($1::date, (now() AT TIME ZONE 'Asia/Makassar')::date - 29)
                              AND COALESCE($2::date, (now() AT TIME ZONE 'Asia/Makassar')::date)
     ORDER BY c.closing_date DESC, c.method DESC`,
    [from, to]
  );
  return rows.map((r) => ({
    ...r,
    threshold_pct: Number(r.threshold_pct),
    diff_pct: r.diff_pct === null ? null : Number(r.diff_pct),
  }));
}

async function close(user, { date, method, counted_amount, note = null }) {
  const chk = await pool.query(
    "SELECT ($1::date > (now() AT TIME ZONE 'Asia/Makassar')::date) AS future",
    [date]
  );
  if (chk.rows[0].future) throw fail(400, 'Tanggal tidak boleh di masa depan');

  const { rows } = await pool.query(
    `WITH sys AS (
       SELECT COALESCE(
         (SELECT system_amount FROM v_daily_system_cash WHERE day = $1::date AND method = $2::text), 0
       ) AS amt
     ), thr AS (
       SELECT COALESCE((SELECT value::numeric FROM settings WHERE key = 'cash_diff_threshold_pct'), 0.02) AS pct
     )
     INSERT INTO cash_closings (closing_date, method, system_amount, counted_amount, threshold_pct, closed_by, note)
     SELECT $1::date, $2::text, sys.amt, $3::int, thr.pct, $4::int, $5::text FROM sys, thr
     ON CONFLICT (closing_date, method) DO UPDATE SET
       system_amount  = EXCLUDED.system_amount,
       counted_amount = EXCLUDED.counted_amount,
       threshold_pct  = EXCLUDED.threshold_pct,
       closed_by      = EXCLUDED.closed_by,
       note           = EXCLUDED.note,
       closed_at      = now()
     RETURNING to_char(closing_date, 'YYYY-MM-DD') AS date, method, system_amount, counted_amount,
               threshold_pct, diff_amount, diff_pct, is_flagged, note, closed_at`,
    [date, method, counted_amount, user.id, note || null]
  );

  const r = rows[0];
  return {
    ...r,
    threshold_pct: Number(r.threshold_pct),
    diff_pct: r.diff_pct === null ? null : Number(r.diff_pct),
  };
}

module.exports = { getDay, history, close };