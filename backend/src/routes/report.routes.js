const router = require('express').Router();
const controller = require('../controllers/report.controller');

router.get('/summary', controller.summary);
router.get('/analytics', controller.analytics);
router.get('/ingredient-usage', controller.ingredientUsage);
router.get('/predictions', controller.prediction);
router.get('/prediction-history', controller.predictionHistory);

module.exports = router;