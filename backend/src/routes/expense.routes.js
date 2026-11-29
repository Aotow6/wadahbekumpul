const router = require('express').Router();
const controller = require('../controllers/expense.controller');
const { requireAuth } = require('../middleware/auth');

router.get('/categories', requireAuth, controller.categories);
router.get('/', requireAuth, controller.list);
router.post('/', requireAuth, controller.create);
router.post('/:id/cancel', requireAuth, controller.cancel);

module.exports = router;