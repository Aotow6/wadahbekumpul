const express = require('express');
const cors = require('cors');
const pool = require('./db/pool');
const { requireAdmin } = require('./middleware/auth');

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/v1/health', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT now() AS waktu');
    res.json({ status: 'ok', db: 'terhubung', waktu: rows[0].waktu });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 'error', db: 'gagal terhubung' });
  }
});

app.use('/api/v1/auth', require('./routes/auth.routes'));
app.use('/api/v1/staff', require('./routes/staff.routes'));
app.use('/api/v1/ingredients', requireAdmin, require('./routes/ingredient.routes'));
app.use('/api/v1/menus', require('./routes/menu.routes'));
app.use('/api/v1/addons', require('./routes/addon.routes'));
app.use('/api/v1/shifts', require('./routes/shift.routes'));
app.use('/api/v1/transactions', require('./routes/transaction.routes'));
app.use('/api/v1/playbox', require('./routes/playbox.routes'));
app.use('/api/v1/expenses', require('./routes/expense.routes'));
app.use('/api/v1/settings', require('./routes/settings.routes'));
app.use('/api/v1/dashboard', require('./routes/dashboard.routes'));
app.use('/api/v1/reports', requireAdmin, require('./routes/report.routes'));
app.use('/api/v1/cash-closings', requireAdmin, require('./routes/cash.routes'));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ status: 'error', message: 'Terjadi kesalahan pada server' });
});

module.exports = app;
