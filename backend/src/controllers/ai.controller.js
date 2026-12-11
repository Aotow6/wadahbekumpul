const service = require('../services/ai.service');
const {
  classifySchema, forecastQuerySchema, promoQuerySchema, chatSchema,
} = require('../validators/ai.validator');
const { handleError, validate } = require('../utils/http');

const wrap = (schema, source, run) => async (req, res, next) => {
  try {
    const v = validate(schema, req[source], res);
    if (!v) return;
    res.json({ status: 'success', data: await run(req, v) });
  } catch (err) {
    handleError(err, res, next);
  }
};

module.exports = {
  classify: wrap(classifySchema, 'body', (req, v) => service.classifyExpense(req.user, v.description)),
  busyHours: wrap(forecastQuerySchema, 'query', (req, v) => service.forecastBusyHours(v)),
  promo: wrap(promoQuerySchema, 'query', (req, v) => service.promoRecommendations(v)),
  chat: wrap(chatSchema, 'body', (req, v) => service.chat(req.user, v)),
};