const router = require('express').Router();
const controller = require('../controllers/ai.controller');
const { requireAuth, requireAdmin } = require('../middleware/auth');

router.post('/expenses/classify', requireAuth, controller.classify);
router.get('/forecast/busy-hours', requireAdmin, controller.busyHours);
router.get('/promo/recommendations', requireAdmin, controller.promo);
router.post('/chat', requireAdmin, controller.chat);

module.exports = router;