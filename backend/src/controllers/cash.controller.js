const service = require('../services/cash.service');
const { dayQuerySchema, historyQuerySchema, closeSchema } = require('../validators/cash.validator');
const { handleError, validate } = require('../utils/http');

async function getDay(req, res, next) {
  try {
    const v = validate(dayQuerySchema, req.query, res);
    if (!v) return;
    res.json({ status: 'success', data: await service.getDay(v) });
  } catch (err) {
    handleError(err, res, next);
  }
}

async function history(req, res, next) {
  try {
    const v = validate(historyQuerySchema, req.query, res);
    if (!v) return;
    res.json({ status: 'success', data: await service.history(v) });
  } catch (err) {
    handleError(err, res, next);
  }
}

async function close(req, res, next) {
  try {
    const v = validate(closeSchema, req.body, res);
    if (!v) return;
    res.status(201).json({ status: 'success', data: await service.close(req.user, v) });
  } catch (err) {
    handleError(err, res, next);
  }
}

module.exports = { getDay, history, close };