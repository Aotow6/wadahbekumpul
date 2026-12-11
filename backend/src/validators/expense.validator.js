const Joi = require('joi');

const createSchema = Joi.object({
  description: Joi.string().trim().min(3).max(200).required(),
  amount: Joi.number().integer().positive().required(),
  category_id: Joi.number().integer().positive().required(),
  payment_method: Joi.string().valid('QRIS', 'Tunai').allow(null),
  spent_at: Joi.date().iso().max('now'),
  // Tautan ke saran AI (opsional): dipakai untuk mencatat apakah saran diterima atau diubah
  ai_log_id: Joi.number().integer().positive().allow(null),
  suggested_category_id: Joi.number().integer().positive().allow(null),
}).required();

const listQuerySchema = Joi.object({
  date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/),
});

const cancelSchema = Joi.object({
  reason: Joi.string().trim().min(3).max(200).required(),
}).required();

const purchaseDetailSchema = Joi.object({
  ingredient_id: Joi.number().integer().positive(),
  name: Joi.when('ingredient_id', {
    is: Joi.exist(),
    then: Joi.string().trim().min(2).max(100),
    otherwise: Joi.string().trim().min(2).max(100).required(),
  }),
  unit: Joi.string().valid('gram', 'ml', 'pcs').required(),
  package_count: Joi.number().integer().positive().required(),
  pack_size: Joi.number().positive().required(),
}).required();

const historyQuerySchema = Joi.object({
  from: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/),
  to: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/),
  category_id: Joi.number().integer().positive(),
  staff_id: Joi.number().integer().positive(),
}).custom((value, helpers) => {
  if (value.from && value.to && value.from > value.to) {
    return helpers.error('date.range');
  }
  return value;
}).messages({ 'date.range': '"from" must be on or before "to"' });

module.exports = {
  createSchema,
  listQuerySchema,
  cancelSchema,
  purchaseDetailSchema,
  historyQuerySchema,
};
