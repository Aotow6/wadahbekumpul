const Joi = require('joi');

const dateStr = Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/);

const dayQuerySchema = Joi.object({ date: dateStr });

const historyQuerySchema = Joi.object({ from: dateStr, to: dateStr });

const closeSchema = Joi.object({
  date: dateStr.required(),
  method: Joi.string().valid('Tunai', 'QRIS').required(),
  counted_amount: Joi.number().integer().min(0).required(),
  note: Joi.string().trim().max(200).allow('', null),
}).required();

module.exports = { dayQuerySchema, historyQuerySchema, closeSchema };