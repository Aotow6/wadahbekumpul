const Joi = require('joi');

const createSchema = Joi.object({
  duration_hours: Joi.number().integer().min(1).max(24).required(),
  payment_method: Joi.string().valid('QRIS', 'Tunai').required(),
  occurred_at: Joi.date().iso().max('now'),
}).required();

const listQuerySchema = Joi.object({
  date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/),
});

const cancelSchema = Joi.object({
  reason: Joi.string().trim().min(3).max(200).required(),
}).required();

module.exports = { createSchema, listQuerySchema, cancelSchema };