const Joi = require('joi');

const recipeItem = Joi.object({
  ingredient_id: Joi.number().integer().positive().required(),
  qty: Joi.number().positive().required(),
  role: Joi.string().valid('utama', 'tambahan').default('utama'),
});

const createMenuSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).required(),
  category: Joi.string().valid('Kopi', 'Non-kopi', 'Makanan', 'Camilan').required(),
  price: Joi.number().integer().positive().required(),
  is_cup: Joi.boolean().default(true),
  recipe: Joi.array().items(recipeItem).default([]),
}).required();

const updateMenuSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100),
  category: Joi.string().valid('Kopi', 'Non-kopi', 'Makanan', 'Camilan'),
  price: Joi.number().integer().positive(),
  is_cup: Joi.boolean(),
  is_active: Joi.boolean(),
  recipe: Joi.array().unique('ingredient_id').items(recipeItem),
}).min(1).required();

module.exports = { createMenuSchema, updateMenuSchema };
