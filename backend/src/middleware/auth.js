const jwt = require('jsonwebtoken');

function requireAdmin(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ status: 'fail', message: 'Token tidak ada' });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (payload.role !== 'admin') {
      return res.status(403).json({ status: 'fail', message: 'Khusus admin' });
    }
    req.user = payload;
    next();
  } catch (err) {
    res.status(401).json({ status: 'fail', message: 'Token tidak valid atau kedaluwarsa' });
  }
}

module.exports = { requireAdmin };