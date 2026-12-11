const express = require('express');
const cors = require('cors');
const pool = require('./db/pool');
const fs = require('fs');
const path = require('path');
const { requireAdmin, requireAuth } = require('./middleware/auth');
const ingredientController = require('./controllers/ingredient.controller');

const app = express();
app.use(cors());
app.use(express.json());
app.use('/api/v1/ai', require('./routes/ai.routes'));

app.get('/api/v1/health', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT now() AS waktu');
    res.json({ status: 'ok', db: 'terhubung', waktu: rows[0].waktu });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 'error', db: 'gagal terhubung' });
  }
});

// Dokumentasi API (Swagger UI) di /api-docs, sumber: docs/openapi.yaml
// Aset tampilan diambil dari CDN karena file statis paket tidak terlayani di Vercel.
try {
  const YAML = require('yaml');
  const spec = YAML.parse(fs.readFileSync(path.join(__dirname, '../docs/openapi.yaml'), 'utf8'));
  const SWAGGER_UI = 'https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14';

  app.get('/api-docs.json', (req, res) => res.json(spec));
  app.get(['/api-docs', '/api-docs/'], (req, res) => {
    res.type('html').send(`<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>API Wadah Berkumpul</title>
  <link rel="stylesheet" href="${SWAGGER_UI}/swagger-ui.css">
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="${SWAGGER_UI}/swagger-ui-bundle.js"></script>
  <script>
    window.ui = SwaggerUIBundle({
      url: '/api-docs.json',
      dom_id: '#swagger-ui',
      persistAuthorization: true,
    });
  </script>
</body>
</html>`);
  });
} catch (err) {
  console.warn('Swagger tidak aktif:', err.message);
}

app.use('/api/v1/auth', require('./routes/auth.routes'));
app.use('/api/v1/staff', require('./routes/staff.routes'));
app.get('/api/v1/ingredients/suggestions', requireAuth, ingredientController.suggestions);
app.use('/api/v1/ingredients', requireAdmin, require('./routes/ingredient.routes'));
app.use('/api/v1/menus', require('./routes/menu.routes'));
app.use('/api/v1/addons', require('./routes/addon.routes'));
app.use('/api/v1/shifts', require('./routes/shift.routes'));
app.use('/api/v1/transactions', require('./routes/transaction.routes'));
app.use('/api/v1/playbox', require('./routes/playbox.routes'));
app.use('/api/v1/expenses', require('./routes/expense.routes'));
app.use('/api/v1/inventory', require('./routes/inventory.routes'));
app.use('/api/v1/settings', require('./routes/settings.routes'));
app.use('/api/v1/dashboard', require('./routes/dashboard.routes'));
app.use('/api/v1/reports', requireAdmin, require('./routes/report.routes'));
app.use('/api/v1/cash-closings', requireAdmin, require('./routes/cash.routes'));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ status: 'error', message: 'Terjadi kesalahan pada server' });
});

module.exports = app;
