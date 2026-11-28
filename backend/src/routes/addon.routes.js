const router = require('express').Router();
const controller = require('../controllers/addon.controller');
const { requireAuth, requireAdmin } = require('../middleware/auth');

router.get('/', requireAuth, controller.list);
router.put('/:id/recipe', requireAdmin, controller.setRecipe);

module.exports = router;