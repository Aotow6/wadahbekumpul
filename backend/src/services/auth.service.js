const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../db/pool');

async function adminLogin(staffId, pin) {
  const { rows } = await pool.query(
    `SELECT id, name, role, pin_hash FROM staff
     WHERE id = $1 AND role = 'admin' AND is_active = TRUE`,
    [staffId]
  );
  const admin = rows[0];
  const valid = admin && (await bcrypt.compare(pin, admin.pin_hash));
  if (!valid) return null;

  const token = jwt.sign(
    { id: admin.id, role: admin.role },
    process.env.JWT_SECRET,
    { expiresIn: '8h' }
  );
  return { token, staff: { id: admin.id, name: admin.name, role: admin.role } };
}

module.exports = { adminLogin };