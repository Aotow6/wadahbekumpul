const Joi = require('joi');

const dateStr = Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/);

const summaryQuerySchema = Joi.object({ from: dateStr, to: dateStr });
const usageQuerySchema = Joi.object({ date: dateStr });

module.exports = { summaryQuerySchema, usageQuerySchema };