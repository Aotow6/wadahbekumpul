const service = require('../services/ingredient.service');
const { createIngredientSchema } = require('../validators/ingredient.validator');

async function list(req, res, next) {
  try {
    res.json({ status: 'success', data: await service.list() });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const { error, value } = createIngredientSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ status: 'fail', message: error.details[0].message });
    }
    const data = await service.create(value);
    res.status(201).json({ status: 'success', data });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ status: 'fail', message: 'Nama bahan sudah ada' });
    }
    next(err);
  }
}

module.exports = { list, create };