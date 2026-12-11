const service = require('../services/ingredient.service');
const {
  createIngredientSchema, updateIngredientSchema, ingredientSuggestionQuerySchema,
} = require('../validators/ingredient.validator');
const { handleError, validate, isId } = require('../utils/http');

async function list(req, res, next) {
  try {
    res.json({ status: 'success', data: await service.list() });
  } catch (err) {
    next(err);
  }
}

async function suggestions(req, res, next) {
  try {
    const v = validate(ingredientSuggestionQuerySchema, req.query, res);
    if (!v) return;
    res.json({ status: 'success', data: await service.suggestions(v.q) });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const v = validate(createIngredientSchema, req.body, res);
    if (!v) return;
    res.status(201).json({ status: 'success', data: await service.create(v) });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ status: 'fail', message: 'Nama bahan sudah ada' });
    }
    handleError(err, res, next);
  }
}

async function update(req, res, next) {
  try {
    if (!isId(req.params.id)) {
      return res.status(400).json({ status: 'fail', message: 'ID bahan tidak valid' });
    }
    const v = validate(updateIngredientSchema, req.body, res);
    if (!v) return;
    const data = await service.update(req.params.id, v);
    if (!data) {
      return res.status(404).json({ status: 'fail', message: 'Bahan tidak ditemukan' });
    }
    res.json({ status: 'success', data });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ status: 'fail', message: 'Nama bahan sudah ada' });
    }
    handleError(err, res, next);
  }
}

module.exports = { list, suggestions, create, update };
