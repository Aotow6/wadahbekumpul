const router = require('express').Router();
const controller = require('../controllers/playbox.controller');
const { requireAuth, requireAdmin } = require('../middleware/auth');

router.get('/', requireAuth, controller.list);
router.post('/', requireAuth, controller.create);
router.post('/:id/cancel', requireAdmin, controller.cancel);

module.exports = router;