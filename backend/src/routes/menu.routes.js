const router = require('express').Router();
const controller = require('../controllers/menu.controller');
const { requireAuth, requireAdmin } = require('../middleware/auth');

router.get('/', requireAuth, controller.list);
router.get('/:id', requireAdmin, controller.getOne);
router.post('/', requireAdmin, controller.create);
router.patch('/:id', requireAdmin, controller.update);

module.exports = router;
