const service = require('../services/dashboard.service');
const { hourlyQuerySchema } = require('../validators/dashboard.validator');
const { handleError, validate } = require('../utils/http');

async function today(req, res, next) {
  try {
    res.json({ status: 'success', data: await service.today() });
  } catch (err) {
    handleError(err, res, next);
  }
}

async function hourly(req, res, next) {
  try {
    const v = validate(hourlyQuerySchema, req.query, res);
    if (!v) return;
    res.json({ status: 'success', data: await service.hourly(v) });
  } catch (err) {
    handleError(err, res, next);
  }
}

module.exports = { today, hourly };
