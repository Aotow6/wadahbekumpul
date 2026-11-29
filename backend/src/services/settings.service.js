const pool = require('../db/pool');

const KEY = 'playbox_rate_per_hour';

async function getPlayboxRate() {
  const { rows } = await pool.query(
    'SELECT value, updated_at FROM settings WHERE key = $1',
    [KEY]
  );
  if (!rows[0]) return { rate_per_hour: null, updated_at: null };
  return { rate_per_hour: Number(rows[0].value), updated_at: rows[0].updated_at };
}

async function setPlayboxRate(ratePerHour) {
  const { rows } = await pool.query(
    `INSERT INTO settings (key, value, description)
     VALUES ($1, $2, 'Tarif PlayBox per jam (rupiah)')
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
     RETURNING value, updated_at`,
    [KEY, String(ratePerHour)]
  );
  return { rate_per_hour: Number(rows[0].value), updated_at: rows[0].updated_at };
}

module.exports = { getPlayboxRate, setPlayboxRate };
