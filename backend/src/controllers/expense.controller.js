const service = require('../services/expense.service');
const {
  createSchema, listQuerySchema, cancelSchema, purchaseDetailSchema, historyQuerySchema,
} = require('../validators/expense.validator');
const { handleError, validate, isId } = require('../utils/http');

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

async function history(req, res, next) {
  try {
    const v = validate(historyQuerySchema, req.query, res);
    if (!v) return;
    res.json({ status: 'success', data: await service.history(req.user, v) });
  } catch (err) {
    handleError(err, res, next);
  }
}

async function attachPurchase(req, res, next) {
  try {
    if (!isId(req.params.id)) {
      return res.status(400).json({ status: 'fail', message: 'ID pengeluaran tidak valid' });
    }
    const v = validate(purchaseDetailSchema, req.body, res);
    if (!v) return;
    res.status(201).json({
      status: 'success',
      data: await service.attachPurchase(req.user, req.params.id, v),
    });
  } catch (err) {
    handleError(err, res, next);
  }
}

async function cancel(req, res, next) {
  try {
    if (!isId(req.params.id)) {
      return res.status(400).json({ status: 'fail', message: 'ID tidak valid' });
    }
    const v = validate(cancelSchema, req.body, res);
    if (!v) return;
    res.json({ status: 'success', data: await service.cancel(req.user, req.params.id, v.reason) });
  } catch (err) {
    handleError(err, res, next);
  }
}

module.exports = { categories, create, list, history, attachPurchase, cancel };