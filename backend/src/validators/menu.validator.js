const Joi = require('joi');

const createMenuSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).required(),
  category: Joi.string().valid('Kopi', 'Non-kopi', 'Makanan', 'Camilan').required(),
  price: Joi.number().integer().positive().required(),
  is_cup: Joi.boolean().default(true),
  recipe: Joi.array().items(
    Joi.object({
      ingredient_id: Joi.number().integer().positive().required(),
      qty: Joi.number().positive().required(),
      role: Joi.string().valid('utama', 'tambahan').default('utama'),
    })
  ).default([]),
}).required();

module.exports = { createMenuSchema };