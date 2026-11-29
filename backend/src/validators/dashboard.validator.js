const Joi = require('joi');

const hourlyQuerySchema = Joi.object({
  date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/),
});

module.exports = { hourlyQuerySchema };
