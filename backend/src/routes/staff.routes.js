const router = require('express').Router();
const controller = require('../controllers/staff.controller');
const { requireAdmin } = require('../middleware/auth');

router.get('/', controller.list);
router.get('/all', requireAdmin, controller.listAll);
router.post('/', requireAdmin, controller.create);
router.patch('/:id', requireAdmin, controller.update);
router.put('/:id/pin', requireAdmin, controller.setPin);

module.exports = router;
