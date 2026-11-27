const Joi = require('joi');

const adminLoginSchema = Joi.object({
  staff_id: Joi.number().integer().positive().required(),
  pin: Joi.string().min(4).max(12).required(),
});

module.exports = { adminLoginSchema };