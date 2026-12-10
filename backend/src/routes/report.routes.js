const router = require('express').Router();
const controller = require('../controllers/report.controller');

router.get('/summary', controller.summary);
router.get('/analytics', controller.analytics);
router.get('/ingredient-usage', controller.ingredientUsage);

module.exports = router;