const service = require('../services/expense.service');
const { createSchema, listQuerySchema } = require('../validators/expense.validator');
const { handleError, validate } = require('../utils/http');

async function categories(req, res, next) {
  try {
    res.json({ status: 'success', data: await service.categories() });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const v = validate(createSchema, req.body, res);
    if (!v) return;
    res.status(201).json({ status: 'success', data: await service.create(req.user, v) });
  } catch (err) {
    handleError(err, res, next);
  }
}

async function list(req, res, next) {
  try {
    const v = validate(listQuerySchema, req.query, res);
    if (!v) return;
    res.json({ status: 'success', data: await service.list(req.user, v) });
  } catch (err) {
    handleError(err, res, next);
  }
}

module.exports = { categories, create, list };