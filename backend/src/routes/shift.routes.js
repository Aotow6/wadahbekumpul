const router = require('express').Router();
const controller = require('../controllers/shift.controller');
const { requireAuth } = require('../middleware/auth');

router.get('/current', requireAuth, controller.current);
router.post('/start', requireAuth, controller.start);
router.post('/end', requireAuth, controller.end);

module.exports = router;