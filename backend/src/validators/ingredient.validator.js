const Joi = require('joi');

const createIngredientSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).required(),
  unit: Joi.string().valid('gram', 'ml', 'pcs').required(),
  purchase_price: Joi.number().integer().min(0).allow(null),
  pack_size: Joi.number().positive().allow(null),
}).required();

const updateIngredientSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100),
  purchase_price: Joi.number().integer().min(0).allow(null),
  pack_size: Joi.number().positive().allow(null),
  is_active: Joi.boolean(),
}).min(1).required();

const ingredientSuggestionQuerySchema = Joi.object({
  q: Joi.string().trim().min(1).max(100).required(),
}).required();

module.exports = {
  createIngredientSchema,
  updateIngredientSchema,
  ingredientSuggestionQuerySchema,
};
