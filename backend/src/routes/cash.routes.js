const router = require('express').Router();
const controller = require('../controllers/cash.controller');

router.get('/', controller.getDay);
router.post('/', controller.close);

module.exports = router;