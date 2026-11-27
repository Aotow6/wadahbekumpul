const Joi = require('joi');

const createTransactionSchema = Joi.object({
  payment_method: Joi.string().valid('QRIS', 'Tunai').required(),
  occurred_at: Joi.date().iso().max('now'),
  note: Joi.string().trim().max(200).allow('', null),
  items: Joi.array().min(1).max(50).items(
    Joi.object({
      menu_id: Joi.number().integer().positive().required(),
      qty: Joi.number().integer().positive().max(99).required(),
      note: Joi.string().trim().max(100).allow('', null),
      addons: Joi.array().items(
        Joi.object({
          addon_id: Joi.number().integer().positive().required(),
          qty: Joi.number().integer().positive().max(99).required(),
        })
      ).unique('addon_id').default([]),
    })
  ).required(),
}).required();

module.exports = { createTransactionSchema };