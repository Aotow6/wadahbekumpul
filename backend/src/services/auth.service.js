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

async function login(staffId, pin) {
  const { rows } = await pool.query(
    `SELECT id, name, role, pin_hash FROM staff
     WHERE id = $1 AND is_active = TRUE`,
    [staffId]
  );
  const user = rows[0];
  const valid = user && user.pin_hash && (await bcrypt.compare(pin, user.pin_hash));
  if (!valid) return null;

  const token = jwt.sign(
    { id: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '12h' }
  );
  return { token, staff: { id: user.id, name: user.name, role: user.role } };
}

module.exports = { adminLogin, login };