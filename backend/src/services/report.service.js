const pool = require('../db/pool');

const num = (v) => (v === null ? null : Number(v));
const FORECAST_PATHS = {
  ds: '/api/v1/forecast/ds-model/week',
  'busy-hours': '/api/v1/forecast/week',
};

async function prediction({ model = 'ds', days = 7 }) {
  const baseUrl = process.env.AI_FORECAST_API_URL;
  const apiKey = process.env.AI_FORECAST_API_KEY;
  if (!baseUrl || !apiKey) {
    const error = new Error('Layanan prediksi belum dikonfigurasi di backend.');
    error.status = 503;
    throw error;
  }

  const path = FORECAST_PATHS[model];
  if (!path) {
    const error = new Error('Model prediksi tidak dikenali.');
    error.status = 400;
    throw error;
  }

  let url;
  try {
    url = new URL(`${baseUrl.replace(/\/+$/, '')}${path}`);
  } catch {
    const error = new Error('AI_FORECAST_API_URL tidak valid di konfigurasi backend.');
    error.status = 503;
    throw error;
  }
  url.searchParams.set('days', String(days));
  if (model === 'busy-hours') url.searchParams.set('metric', 'transactions');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  let response;
  try {
    response = await fetch(url, {
      headers: { 'X-API-Key': apiKey },
      signal: controller.signal,
    });
  } catch (err) {
    const error = new Error(
      err.name === 'AbortError'
        ? 'Layanan prediksi terlalu lama merespons.'
        : 'Tidak bisa menghubungi layanan prediksi.'
    );
    error.status = 503;
    throw error;
  } finally {
    clearTimeout(timeout);
  }

  let body;
  try {
    body = await response.json();
  } catch {
    const error = new Error('Respons layanan prediksi bukan JSON yang valid.');
    error.status = 502;
    throw error;
  }
  if (!response.ok || body?.status !== 'success') {
    const error = new Error(body?.message || 'Layanan prediksi mengembalikan kesalahan.');
    error.status = response.status >= 500 ? 503 : 502;
    throw error;
  }
  return { model, data: body.data };
}

const numericFields = [
  'transactions', 'sales', 'hpp', 'gross_profit', 'cups', 'playbox',
  'playbox_hours', 'expenses_deducted', 'profit_loss',
];
const booleanFields = ['hpp_incomplete'];

async function summary({ from = null, to = null }) {
  const { rows } = await pool.query(
    `SELECT to_char(day, 'YYYY-MM-DD') AS day, transactions, sales, hpp, gross_profit,
            cups, playbox, playbox_hours, expenses_deducted, profit_loss, hpp_incomplete
     FROM v_daily_summary
     WHERE day BETWEEN COALESCE($1::date, (now() AT TIME ZONE 'Asia/Makassar')::date - 29)
                   AND COALESCE($2::date, (now() AT TIME ZONE 'Asia/Makassar')::date)
     ORDER BY day DESC`,
    [from, to]
  );

  const days = rows.map((r) => Object.fromEntries(
    Object.entries(r).map(([key, value]) => [
      key,
      numericFields.includes(key) ? num(value) : booleanFields.includes(key) ? Boolean(value) : value,
    ])
  ));

  const totals = days.reduce(
    (t, d) => ({
      transactions: t.transactions + d.transactions,
      sales: t.sales + d.sales,
      hpp: t.hpp + d.hpp,
      gross_profit: t.gross_profit + d.gross_profit,
      cups: t.cups + d.cups,
      playbox: t.playbox + d.playbox,
      expenses_deducted: t.expenses_deducted + d.expenses_deducted,
      profit_loss: t.profit_loss + d.profit_loss,
    }),
    {
      transactions: 0, sales: 0, hpp: 0, gross_profit: 0, cups: 0, playbox: 0,
      expenses_deducted: 0, profit_loss: 0,
    }
  );

  return { days, totals };
}

async function analytics({ from = null, to = null }) {
  const [report, menuResult, hourlyResult] = await Promise.all([
    summary({ from, to }),
    pool.query(
      `WITH sold AS (
         SELECT ti.menu_id, SUM(ti.qty)::int AS quantity,
                SUM(ti.qty * ti.unit_price)::float8 AS sales
         FROM transaction_items ti
         JOIN v_transaction_totals v ON v.transaction_id = ti.transaction_id
         WHERE v.status = 'SELESAI'
           AND (v.occurred_at AT TIME ZONE 'Asia/Makassar')::date
               BETWEEN COALESCE($1::date, (now() AT TIME ZONE 'Asia/Makassar')::date - 29)
                   AND COALESCE($2::date, (now() AT TIME ZONE 'Asia/Makassar')::date)
         GROUP BY ti.menu_id
       )
       SELECT m.id, m.name, m.category,
              COALESCE(s.quantity, 0)::int AS quantity,
              COALESCE(s.sales, 0)::float8 AS sales,
              c.price::float8 AS price,
              c.hpp::float8 AS hpp,
              c.margin_rp::float8 AS margin_rp,
              c.margin_pct::float8 AS margin_pct
       FROM menus m
       JOIN v_menu_costing c ON c.menu_id = m.id
       LEFT JOIN sold s ON s.menu_id = m.id
       WHERE m.is_active = TRUE AND c.hpp IS NOT NULL AND COALESCE(s.quantity, 0) > 0
       ORDER BY c.margin_pct DESC NULLS LAST, s.quantity DESC`,
      [from, to]
    ),
    pool.query(
      `WITH params AS (
         SELECT COALESCE($1::date, (now() AT TIME ZONE 'Asia/Makassar')::date - 29) AS from_day,
                COALESCE($2::date, (now() AT TIME ZONE 'Asia/Makassar')::date) AS to_day
       ), operating_days AS (
         SELECT DISTINCT (v.occurred_at AT TIME ZONE 'Asia/Makassar')::date AS day
         FROM v_transaction_totals v CROSS JOIN params p
         WHERE v.status = 'SELESAI'
           AND (v.occurred_at AT TIME ZONE 'Asia/Makassar')::date BETWEEN p.from_day AND p.to_day
       ), day_counts AS (
         SELECT EXTRACT(ISODOW FROM day)::int AS weekday, COUNT(*)::int AS operating_days
         FROM operating_days
         GROUP BY 1
       ), hourly_counts AS (
         SELECT EXTRACT(ISODOW FROM (v.occurred_at AT TIME ZONE 'Asia/Makassar'))::int AS weekday,
                EXTRACT(HOUR FROM (v.occurred_at AT TIME ZONE 'Asia/Makassar'))::int AS hour,
                COUNT(*)::int AS transactions
         FROM v_transaction_totals v CROSS JOIN params p
         WHERE v.status = 'SELESAI'
           AND (v.occurred_at AT TIME ZONE 'Asia/Makassar')::date BETWEEN p.from_day AND p.to_day
         GROUP BY 1, 2
       ), weekdays AS (
         SELECT generate_series(1, 7)::int AS weekday
       ), hours AS (
         SELECT unnest(ARRAY[9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1]) AS hour
       )
       SELECT w.weekday, h.hour,
              COALESCE(hc.transactions, 0)::int AS transactions,
              COALESCE(dc.operating_days, 0)::int AS operating_days,
              CASE WHEN COALESCE(dc.operating_days, 0) = 0 THEN 0
                   ELSE COALESCE(hc.transactions, 0)::float8 / dc.operating_days
              END AS average_transactions
       FROM weekdays w
       CROSS JOIN hours h
       LEFT JOIN day_counts dc ON dc.weekday = w.weekday
       LEFT JOIN hourly_counts hc ON hc.weekday = w.weekday AND hc.hour = h.hour
       ORDER BY w.weekday, h.hour`,
      [from, to]
    ),
  ]);

  return {
    ...report,
    menu_margins: menuResult.rows.map((row) => Object.fromEntries(
      Object.entries(row).map(([key, value]) => [
        key,
        ['quantity', 'sales', 'price', 'hpp', 'margin_rp', 'margin_pct'].includes(key) ? num(value) : value,
      ])
    )),
    hourly: hourlyResult.rows.map((row) => ({
      weekday: Number(row.weekday),
      hour: Number(row.hour),
      transactions: Number(row.transactions),
      operating_days: Number(row.operating_days),
      average_transactions: Number(row.average_transactions),
    })),
  };
}

async function ingredientUsage({ date = null }) {
  const { rows } = await pool.query(
    `SELECT ingredient_id, name, unit, qty_used, cost
     FROM v_daily_ingredient_usage
     WHERE day = COALESCE($1::date, (now() AT TIME ZONE 'Asia/Makassar')::date)
     ORDER BY name`,
    [date]
  );
  return rows.map((r) => ({ ...r, qty_used: num(r.qty_used), cost: num(r.cost) }));
}

async function predictionHistory({ from, to }) {
  const { rows } = await pool.query(
    `WITH params AS (
       SELECT $1::date AS from_day, $2::date AS to_day
     ), transactions AS (
       SELECT v.transaction_id,
              (v.occurred_at AT TIME ZONE 'Asia/Makassar')::date AS calendar_day,
              EXTRACT(HOUR FROM (v.occurred_at AT TIME ZONE 'Asia/Makassar'))::int AS hour
       FROM v_transaction_totals v CROSS JOIN params p
       WHERE v.status = 'SELESAI'
         AND (v.occurred_at AT TIME ZONE 'Asia/Makassar')::date
             BETWEEN p.from_day AND p.to_day
     ), operational AS (
       SELECT transaction_id,
              CASE WHEN hour < 6 THEN calendar_day - 1 ELSE calendar_day END AS day,
              hour
       FROM transactions
       WHERE hour IN (0, 1) OR hour BETWEEN 9 AND 23
     ), operating_days AS (
       SELECT DISTINCT day FROM operational
     ), hours AS (
       SELECT unnest(ARRAY[9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1]) AS hour
     ), hourly_counts AS (
       SELECT day, hour, COUNT(*)::int AS transactions
       FROM operational
       GROUP BY day, hour
     ), daily_cups AS (
       SELECT o.day, SUM(ti.qty)::float8 AS cups
       FROM operational o
       JOIN transaction_items ti ON ti.transaction_id = o.transaction_id
       JOIN menus m ON m.id = ti.menu_id
       WHERE m.category IN ('Kopi', 'Non-kopi')
       GROUP BY o.day
     )
     SELECT 'hourly' AS kind, to_char(d.day, 'YYYY-MM-DD') AS day,
            h.hour, COALESCE(c.transactions, 0)::int AS transactions, NULL::float8 AS cups
     FROM operating_days d
     CROSS JOIN hours h
     LEFT JOIN hourly_counts c ON c.day = d.day AND c.hour = h.hour
     UNION ALL
     SELECT 'daily' AS kind, to_char(d.day, 'YYYY-MM-DD') AS day,
            NULL::int AS hour, NULL::int AS transactions, COALESCE(c.cups, 0)::float8 AS cups
     FROM operating_days d
     LEFT JOIN daily_cups c ON c.day = d.day
     ORDER BY kind, day, hour`,
    [from, to]
  );
  const hourly = [];
  const daily = [];
  for (const row of rows) {
    if (row.kind === 'hourly') {
      hourly.push({ date: row.day, hour: row.hour, transactions: num(row.transactions) });
    } else {
      daily.push({ date: row.day, cups: num(row.cups) });
    }
  }
  return {
    data_through: daily.length ? daily[daily.length - 1].date : null,
    hourly,
    daily,
  };
}

module.exports = { summary, analytics, ingredientUsage, prediction, predictionHistory };