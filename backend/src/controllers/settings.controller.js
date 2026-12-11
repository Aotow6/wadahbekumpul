const service = require('../services/settings.service');
const { playboxRateSchema } = require('../validators/settings.validator');
const { handleError, validate } = require('../utils/http');

async function getPlayboxRate(req, res, next) {
  try {
    res.json({ status: 'success', data: await service.getPlayboxRate() });
  } catch (err) {
    handleError(err, res, next);
  }
}

async function setPlayboxRate(req, res, next) {
  try {
    const v = validate(playboxRateSchema, req.body, res);
    if (!v) return;
    res.json({ status: 'success', data: await service.setPlayboxRate(v.rate_per_hour) });
  } catch (err) {
    handleError(err, res, next);
  }
}

module.exports = { getPlayboxRate, setPlayboxRate };
