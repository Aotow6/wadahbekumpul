const router = require('express').Router();
const controller = require('../controllers/cash.controller');

router.get('/', controller.getDay);
router.get('/history', controller.history);
router.post('/', controller.close);

module.exports = router;