const router = require('express').Router();
const controller = require('../controllers/inventory.controller');
const { requireAuth, requireAdmin } = require('../middleware/auth');

router.get('/', requireAuth, controller.list);
router.get('/availability', requireAuth, controller.availability);
router.put('/:ingredientId/opening', requireAdmin, controller.setOpeningStock);

module.exports = router;
