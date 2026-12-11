const Joi = require('joi');

const promoQuerySchema = Joi.object({
  days: Joi.number().valid(14, 60, 180).default(14),
  as_of: Joi.string().pattern(/^\\d{4}-\\d{2}-\\d{2}$/).optional(),
  source: Joi.string().valid('detail', 'summary').default('summary'),
});

module.exports = { promoQuerySchema };
