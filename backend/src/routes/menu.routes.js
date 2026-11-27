const router = require('express').Router();
const controller = require('../controllers/menu.controller');
const { requireAdmin } = require('../middleware/auth');

router.get('/', controller.list);
router.post('/', requireAdmin, controller.create);

module.exports = router;