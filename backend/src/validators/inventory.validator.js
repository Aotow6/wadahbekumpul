const Joi = require('joi');

const openingStockSchema = Joi.object({
  full_packages: Joi.number().integer().min(0).required(),
  open_pack_remaining: Joi.number().min(0).default(0),
  pack_size: Joi.number().positive().required(),
  unit: Joi.string().valid('gram', 'ml', 'pcs').required(),
}).required();

module.exports = { openingStockSchema };
