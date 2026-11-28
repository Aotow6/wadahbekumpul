const Joi = require('joi');

const setRecipeSchema = Joi.object({
  recipe: Joi.array().min(1).unique('ingredient_id').items(
    Joi.object({
      ingredient_id: Joi.number().integer().positive().required(),
      qty: Joi.number().positive().required(),
    })
  ).required(),
}).required();

module.exports = { setRecipeSchema };