const router = require('express').Router();
const controller = require('../controllers/menu.controller');
const { requireAdmin } = require('../middleware/auth');

router.get('/', controller.list);
router.get('/:id', requireAdmin, controller.getOne);
router.post('/', requireAdmin, controller.create);
router.patch('/:id', requireAdmin, controller.update);

module.exports = router;
