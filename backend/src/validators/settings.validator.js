const Joi = require('joi');

const playboxRateSchema = Joi.object({
  rate_per_hour: Joi.number().integer().positive().max(1000000).required(),
}).required();

module.exports = { playboxRateSchema };
