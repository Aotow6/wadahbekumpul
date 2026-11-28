const service = require('../services/playbox.service');
const { createSchema, listQuerySchema, cancelSchema } = require('../validators/playbox.validator');
const { handleError, validate } = require('../utils/http');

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

async function cancel(req, res, next) {
  try {
    if (!/^\d+$/.test(req.params.id)) {
      return res.status(400).json({ status: 'fail', message: 'ID tidak valid' });
    }
    const v = validate(cancelSchema, req.body, res);
    if (!v) return;
    res.json({ status: 'success', data: await service.cancel(req.params.id, v.reason) });
  } catch (err) {
    handleError(err, res, next);
  }
}

module.exports = { create, list, cancel };