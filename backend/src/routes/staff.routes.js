const router = require('express').Router();
const controller = require('../controllers/staff.controller');

router.get('/', controller.list);

module.exports = router;