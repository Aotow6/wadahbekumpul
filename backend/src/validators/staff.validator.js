const Joi = require('joi');

const pin = Joi.string().min(4).max(12);
const label = Joi.string().valid('Pagi', 'Sore', 'Cadangan').allow(null);

const createStaffSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).required(),
  role: Joi.string().valid('staff', 'admin').default('staff'),
  shift_label: label,
  pin: pin.required(),
}).required();

const updateStaffSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100),
  shift_label: label,
  is_active: Joi.boolean(),
}).min(1).required();

const setPinSchema = Joi.object({ pin: pin.required() }).required();

module.exports = { createStaffSchema, updateStaffSchema, setPinSchema };
