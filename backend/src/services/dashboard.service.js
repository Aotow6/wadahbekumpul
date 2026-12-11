const pool = require('../db/pool');

async function today() {
  const { rows } = await pool.query(
    `WITH d AS (SELECT (now() AT TIME ZONE 'Asia/Makassar')::date AS day)
     SELECT to_char(d.day, 'YYYY-MM-DD') AS date,
            COALESCE(s.transactions, 0)::int  AS transactions,
            COALESCE(s.sales, 0)::int         AS sales,
            COALESCE(s.cups, 0)::int          AS cups,
            COALESCE(s.playbox, 0)::int       AS playbox,
            COALESCE(s.playbox_hours, 0)::int AS playbox_hours
     FROM d LEFT JOIN v_daily_summary s ON s.day = d.day`
  );
  return rows[0];
}

async function hourly({ date = null }) {
  const { rows } = await pool.query(
    `WITH d AS (
       SELECT COALESCE($1::date, (now() AT TIME ZONE 'Asia/Makassar')::date) AS day
     ), agg AS (
       SELECT EXTRACT(HOUR FROM v.occurred_at AT TIME ZONE 'Asia/Makassar')::int AS hour,
              COUNT(*)::int AS transactions,
              SUM(v.total_amount)::int AS sales,
              SUM(v.cups)::int AS cups
       FROM v_transaction_totals v, d
       WHERE v.status = 'SELESAI'
         AND (v.occurred_at AT TIME ZONE 'Asia/Makassar')::date = d.day
       GROUP BY 1
     )
     SELECT to_char((SELECT day FROM d), 'YYYY-MM-DD') AS date, h.hour,
            COALESCE(a.transactions, 0) AS transactions,
            COALESCE(a.sales, 0)        AS sales,
            COALESCE(a.cups, 0)         AS cups
     FROM generate_series(0, 23) AS h(hour)
     LEFT JOIN agg a ON a.hour = h.hour
     ORDER BY h.hour`,
    [date]
  );

  const hours = rows.map(({ hour, transactions, sales, cups }) => ({ hour, transactions, sales, cups }));
  const peak = hours.reduce((best, h) => (h.sales > (best ? best.sales : 0) ? h : best), null);
  return { date: rows[0].date, peak_hour: peak ? peak.hour : null, hours };
}

module.exports = { today, hourly };
