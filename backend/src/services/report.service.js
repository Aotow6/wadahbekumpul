const pool = require('../db/pool');

const num = (v) => (v === null ? null : Number(v));

async function predictionHistory() {
  const { rows } = await pool.query(
    `WITH completed AS (
       SELECT v.transaction_id,
              v.occurred_at AT TIME ZONE 'Asia/Makassar' AS local_occurred_at,
              COALESCE(v.total_amount, 0)::float8 AS omzet_rp,
              COALESCE(v.cups, 0)::float8 AS gelas,
              COALESCE(items.qty_item, 0)::float8 AS qty_item
       FROM v_transaction_totals v
       LEFT JOIN (
         SELECT transaction_id, SUM(qty)::float8 AS qty_item
         FROM transaction_items
         GROUP BY transaction_id
       ) items ON items.transaction_id = v.transaction_id
       WHERE v.status = 'SELESAI'
     ), operational AS (
       SELECT CASE
                WHEN EXTRACT(HOUR FROM local_occurred_at)::int BETWEEN 1 AND 5
                  THEN local_occurred_at::date - 1
                ELSE local_occurred_at::date
              END AS tanggal,
              EXTRACT(HOUR FROM local_occurred_at)::int AS jam,
              omzet_rp, gelas, qty_item
       FROM completed
     ), harian AS (
       SELECT tanggal, COUNT(*)::int AS jumlah_struk,
              SUM(gelas)::float8 AS gelas, SUM(qty_item)::float8 AS qty_item,
              SUM(omzet_rp)::float8 AS omzet_rp
       FROM operational
       GROUP BY tanggal
     ), per_jam AS (
       SELECT tanggal, jam, COUNT(*)::int AS jumlah_struk,
              SUM(qty_item)::float8 AS qty_item, SUM(omzet_rp)::float8 AS omzet_rp
       FROM operational
       WHERE jam = ANY(ARRAY[9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1])
       GROUP BY tanggal, jam
     )
     SELECT (SELECT to_char(MIN(tanggal), 'YYYY-MM-DD') FROM operational) AS covered_from,
            (SELECT to_char(MAX(tanggal), 'YYYY-MM-DD') FROM operational) AS data_through,
            COALESCE(
              (SELECT json_agg(json_build_object(
                 'tanggal', to_char(tanggal, 'YYYY-MM-DD'),
                 'jumlah_struk', jumlah_struk,
                 'gelas', gelas,
                 'qty_item', qty_item,
                 'omzet_rp', omzet_rp
               ) ORDER BY tanggal) FROM harian),
              '[]'::json
            ) AS harian,
            COALESCE(
              (SELECT json_agg(json_build_object(
                 'tanggal', to_char(tanggal, 'YYYY-MM-DD'),
                 'jam', jam,
                 'jumlah_struk', jumlah_struk,
                 'qty_item', qty_item,
                 'omzet_rp', omzet_rp
               ) ORDER BY tanggal, jam) FROM per_jam),
              '[]'::json
            ) AS per_jam`
  );
  return rows[0];
}

async function prediction({ days = 7 }) {
  const baseUrl = process.env.DATA_SCIENCE_API_URL;
  const apiKey = process.env.DATA_SCIENCE_API_KEY;
  if (!baseUrl || !apiKey) {
    const error = new Error('Layanan prediksi Data Science belum dikonfigurasi di backend.');
    error.status = 503;
    throw error;
  }

  let url;
  try {
    url = new URL(`${baseUrl.replace(/\/+$/, '')}/prediksi/mingguan`);
  } catch {
    const error = new Error('DATA_SCIENCE_API_URL tidak valid di konfigurasi backend.');
    error.status = 503;
    throw error;
  }
  url.searchParams.set('hari', String(days));

  const history = await predictionHistory();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  let response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'X-API-Key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(history),
      signal: controller.signal,
    });

    if (response.status === 405) {
      response = await fetch(url, {
        method: 'GET',
        headers: { 'X-API-Key': apiKey },
        signal: controller.signal,
      });
    }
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
  if (!response.ok || !body || typeof body !== 'object' || !Array.isArray(body.harian)) {
    const error = new Error(body?.message || body?.detail || 'Layanan prediksi Data Science mengembalikan kesalahan.');
    error.status = response.status >= 500 ? 503 : 502;
    throw error;
  }
  return body;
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

module.exports = { summary, analytics, ingredientUsage, prediction };