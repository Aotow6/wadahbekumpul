const Joi = require('joi');

const classifySchema = Joi.object({
  description: Joi.string().trim().min(2).max(300).required(),
}).required();

const forecastQuerySchema = Joi.object({
  date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/),
  weeks: Joi.number().integer().min(1).max(26),
  metric: Joi.string().valid('transactions', 'cups', 'sales'),
});

const promoQuerySchema = Joi.object({
  days: Joi.number().integer().min(1).max(60),
  top_n: Joi.number().integer().min(1).max(20),
  mode: Joi.string().valid('auto', 'nominal', 'percent'),
});

const chatSchema = Joi.object({
  question: Joi.string().trim().min(2).max(500).required(),
  days: Joi.number().integer().min(1).max(60).default(14),
}).required();

module.exports = { classifySchema, forecastQuerySchema, promoQuerySchema, chatSchema };