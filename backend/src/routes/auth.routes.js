const router = require('express').Router();
const controller = require('../controllers/auth.controller');

router.post('/admin-login', controller.adminLogin);

const { requireAdmin } = require('../middleware/auth');

router.get('/me', requireAdmin, (req, res) => {
  res.json({ status: 'success', data: req.user });
});

router.post('/login', controller.login);

module.exports = router;