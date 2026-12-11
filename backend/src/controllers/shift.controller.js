const Joi = require('joi');
const service = require('../services/shift.service');

const startSchema = Joi.object({
  shift_label: Joi.string().valid('Pagi', 'Sore', 'Cadangan'),
});

async function current(req, res, next) {
  try {
    res.json({ status: 'success', data: await service.getCurrent(req.user.id) });
  } catch (err) {
    next(err);
  }
}

async function start(req, res, next) {
  try {
    const { error, value } = startSchema.validate(req.body || {});
    if (error) {
      return res.status(400).json({ status: 'fail', message: error.details[0].message });
    }
    const data = await service.start(req.user.id, value.shift_label);
    res.status(201).json({ status: 'success', data });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ status: 'fail', message: 'Shift sudah berjalan' });
    }
    next(err);
  }
}

async function end(req, res, next) {
  try {
    const data = await service.end(req.user.id);
    if (!data) {
      return res.status(409).json({ status: 'fail', message: 'Tidak ada shift yang berjalan' });
    }
    res.json({ status: 'success', data });
  } catch (err) {
    next(err);
  }
}

module.exports = { current, start, end };