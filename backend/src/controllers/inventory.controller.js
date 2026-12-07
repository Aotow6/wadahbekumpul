const service = require('../services/inventory.service');
const { openingStockSchema } = require('../validators/inventory.validator');
const { handleError, validate, isId } = require('../utils/http');

async function list(req, res, next) {
  try {
    res.json({ status: 'success', data: await service.list() });
  } catch (err) {
    next(err);
  }
}

async function availability(req, res, next) {
  try {
    res.json({ status: 'success', data: await service.availability() });
  } catch (err) {
    next(err);
  }
}

async function setOpeningStock(req, res, next) {
  try {
    if (!isId(req.params.ingredientId)) {
      return res.status(400).json({ status: 'fail', message: 'ID bahan tidak valid' });
    }
    const v = validate(openingStockSchema, req.body, res);
    if (!v) return;
    res.json({
      status: 'success',
      data: await service.setOpeningStock(req.user, req.params.ingredientId, v),
    });
  } catch (err) {
    handleError(err, res, next);
  }
}

module.exports = { list, availability, setOpeningStock };
