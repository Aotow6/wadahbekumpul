const router = require('express').Router();
const controller = require('../controllers/transaction.controller');
const { requireAuth } = require('../middleware/auth');

router.post('/', requireAuth, controller.create);

module.exports = router;