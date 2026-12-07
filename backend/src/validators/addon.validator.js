const Joi = require('joi');

const recipeSchema = Joi.array().min(1).unique('ingredient_id').items(
  Joi.object({
    ingredient_id: Joi.number().integer().positive().required(),
    qty: Joi.number().positive().required(),
  })
);

const setRecipeSchema = Joi.object({
  recipe: recipeSchema.required(),
}).required();

const saveAddonSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).required(),
  price: Joi.number().integer().min(0).required(),
  menu_category: Joi.string().trim().min(2).max(50).required(),
  recipe: recipeSchema.required(),
}).required();

module.exports = { setRecipeSchema, saveAddonSchema };