const service = require('../services/staff.service');
const {
  createStaffSchema, updateStaffSchema, setPinSchema,
} = require('../validators/staff.validator');
const { handleError, validate, isId } = require('../utils/http');

async function list(req, res, next) {
  try {
    res.json({ status: 'success', data: await service.getActiveStaff() });
  } catch (err) {
    next(err);
  }
}

async function listAll(req, res, next) {
  try {
    res.json({ status: 'success', data: await service.listAll() });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const v = validate(createStaffSchema, req.body, res);
    if (!v) return;
    res.status(201).json({ status: 'success', data: await service.create(v) });
  } catch (err) {
    handleError(err, res, next);
  }
}

async function update(req, res, next) {
  try {
    if (!isId(req.params.id)) {
      return res.status(400).json({ status: 'fail', message: 'ID staff tidak valid' });
    }
    const v = validate(updateStaffSchema, req.body, res);
    if (!v) return;
    res.json({ status: 'success', data: await service.update(req.user, req.params.id, v) });
  } catch (err) {
    handleError(err, res, next);
  }
}

async function setPin(req, res, next) {
  try {
    if (!isId(req.params.id)) {
      return res.status(400).json({ status: 'fail', message: 'ID staff tidak valid' });
    }
    const v = validate(setPinSchema, req.body, res);
    if (!v) return;
    await service.setPin(req.params.id, v.pin);
    res.json({ status: 'success', message: 'PIN diperbarui' });
  } catch (err) {
    handleError(err, res, next);
  }
}

module.exports = { list, listAll, create, update, setPin };
