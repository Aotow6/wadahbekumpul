require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('../src/db/pool');

async function main() {
  const pin = process.env.ADMIN_PIN;
  if (!pin) throw new Error('Isi ADMIN_PIN di .env dulu');

  const hash = await bcrypt.hash(pin, 10);
  await pool.query(
    `INSERT INTO staff (name, role, pin_hash) VALUES ($1, 'admin', $2)`,
    ['Galang', hash]
  );

  for (const name of ['Abiyu Akmal Sugiyanto', 'Riyan Diqy', 'Nayla']) {
    await pool.query(`INSERT INTO staff (name) VALUES ($1)`, [name]);
  }

  console.log('Seed staff selesai');
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});