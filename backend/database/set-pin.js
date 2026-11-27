require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('../src/db/pool');

async function main() {
  const [id, pin] = process.argv.slice(2);
  if (!id || !pin) throw new Error('Pakai: node database/set-pin.js <staff_id> <pin>');

  const hash = await bcrypt.hash(pin, 10);
  const r = await pool.query('UPDATE staff SET pin_hash = $1 WHERE id = $2', [hash, Number(id)]);
  console.log(r.rowCount ? 'PIN diperbarui' : 'Staff tidak ditemukan');
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});