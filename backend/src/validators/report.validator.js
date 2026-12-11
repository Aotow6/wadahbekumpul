const Joi = require('joi');

const dateStr = Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/);

const summaryQuerySchema = Joi.object({ from: dateStr, to: dateStr });
const usageQuerySchema = Joi.object({ date: dateStr });
const predictionQuerySchema = Joi.object({
  days: Joi.number().integer().min(1).max(14).default(7),
});

module.exports = {
  summaryQuerySchema,
  usageQuerySchema,
  predictionQuerySchema,
};