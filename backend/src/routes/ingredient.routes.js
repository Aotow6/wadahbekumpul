const router = require('express').Router();
const controller = require('../controllers/ingredient.controller');

router.get('/', controller.list);
router.post('/', controller.create);
router.patch('/:id', controller.update);

module.exports = router;
