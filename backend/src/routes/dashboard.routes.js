const router = require('express').Router();
const controller = require('../controllers/dashboard.controller');
const { requireAuth, requireAdmin } = require('../middleware/auth');

router.get('/today', requireAuth, controller.today);
router.get('/hourly', requireAdmin, controller.hourly);

module.exports = router;
