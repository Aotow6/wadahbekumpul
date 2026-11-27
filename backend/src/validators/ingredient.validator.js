const Joi = require('joi');

const createIngredientSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).required(),
  unit: Joi.string().valid('gram', 'ml', 'pcs').required(),
  purchase_price: Joi.number().integer().min(0).allow(null),
  pack_size: Joi.number().positive().allow(null),
}).required();

module.exports = { createIngredientSchema };