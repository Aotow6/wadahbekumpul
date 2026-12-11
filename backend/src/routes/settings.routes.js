const router = require('express').Router();
const controller = require('../controllers/settings.controller');
const { requireAuth, requireAdmin } = require('../middleware/auth');

router.get('/playbox-rate', requireAuth, controller.getPlayboxRate);
router.put('/playbox-rate', requireAdmin, controller.setPlayboxRate);

module.exports = router;
