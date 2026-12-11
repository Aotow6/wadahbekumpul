const jwt = require('jsonwebtoken');

function authenticate(req, res) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    res.status(401).json({ status: 'fail', message: 'Token tidak ada' });
    return null;
  }
  try {
    return jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    res.status(401).json({ status: 'fail', message: 'Token tidak valid atau kedaluwarsa' });
    return null;
  }
}

function requireAuth(req, res, next) {
  const payload = authenticate(req, res);
  if (!payload) return;
  req.user = payload;
  next();
}

function requireAdmin(req, res, next) {
  const payload = authenticate(req, res);
  if (!payload) return;
  if (payload.role !== 'admin') {
    return res.status(403).json({ status: 'fail', message: 'Khusus admin' });
  }
  req.user = payload;
  next();
}

module.exports = { requireAuth, requireAdmin };