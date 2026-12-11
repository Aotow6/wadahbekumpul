const Joi = require('joi');

const adminLoginSchema = Joi.object({
  staff_id: Joi.number().integer().positive().required(),
  pin: Joi.string().min(4).max(12).required(),
});

const loginSchema = Joi.object({
  staff_id: Joi.number().integer().positive().required(),
  pin: Joi.string().min(4).max(12).required(),
}).required();

module.exports = { adminLoginSchema, loginSchema };