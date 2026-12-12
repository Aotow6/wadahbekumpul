const Joi = require('joi');

const dateStr = Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/);

const classifySchema = Joi.object({
  description: Joi.string().trim().min(2).max(300).required(),
}).required();

// as_of = batas tanggal data yang dianggap "hari ini" oleh layanan AI
const forecastQuerySchema = Joi.object({
  date: dateStr,
  as_of: dateStr,
  weeks: Joi.number().integer().min(1).max(26),
  metric: Joi.string().valid('transactions', 'cups', 'sales'),
  source: Joi.string().valid('hourly', 'transactions'),
  smooth: Joi.boolean(),
});

const promoQuerySchema = Joi.object({
  days: Joi.number().valid(14, 60, 180),
  as_of: dateStr,
  source: Joi.string().valid('summary', 'detail'),
  top_n: Joi.number().integer().min(1).max(20),
  mode: Joi.string().valid('auto', 'nominal', 'percent'),
  exclude_categories: Joi.string().trim().max(200),
});

const chatSchema = Joi.object({
  question: Joi.string().trim().min(2).max(500).required(),
  days: Joi.number().integer().min(1).max(180).default(180),
  as_of: dateStr,
  engine: Joi.string().valid('gemini', 'local').default('gemini'),
}).required();

module.exports = { classifySchema, forecastQuerySchema, promoQuerySchema, chatSchema };
