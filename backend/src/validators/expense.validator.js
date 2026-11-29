const Joi = require('joi');

const createSchema = Joi.object({
  description: Joi.string().trim().min(3).max(200).required(),
  amount: Joi.number().integer().positive().required(),
  category_id: Joi.number().integer().positive().required(),
  payment_method: Joi.string().valid('QRIS', 'Tunai').allow(null),
  spent_at: Joi.date().iso().max('now'),
}).required();

const listQuerySchema = Joi.object({
  date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/),
});

const cancelSchema = Joi.object({
  reason: Joi.string().trim().min(3).max(200).required(),
}).required();

module.exports = { createSchema, listQuerySchema, cancelSchema };
