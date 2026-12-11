const router = require('express').Router();
const controller = require('../controllers/transaction.controller');
const { requireAuth } = require('../middleware/auth');

router.get('/', requireAuth, controller.list);
router.get('/:id', requireAuth, controller.detail);
router.post('/', requireAuth, controller.create);
router.post('/:id/cancel', requireAuth, controller.cancel);

module.exports = router;