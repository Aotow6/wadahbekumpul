const service = require('../services/transaction.service');
const {
  createTransactionSchema, listQuerySchema, cancelSchema,
} = require('../validators/transaction.validator');

const isId = (v) => /^\d+$/.test(v);

function handle(err, res, next) {
  if (err.status) {
    return res.status(err.status).json({ status: 'fail', message: err.message });
  }
  next(err);
}

async function create(req, res, next) {
  try {
    const { error, value } = createTransactionSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ status: 'fail', message: error.details[0].message });
    }
    const data = await service.create(req.user, value);
    res.status(201).json({ status: 'success', data });
  } catch (err) {
    handle(err, res, next);
  }
}

async function list(req, res, next) {
  try {
    const { error, value } = listQuerySchema.validate(req.query);
    if (error) {
      return res.status(400).json({ status: 'fail', message: error.details[0].message });
    }
    const data = await service.list(req.user, value);
    res.json({ status: 'success', data });
  } catch (err) {
    handle(err, res, next);
  }
}

async function detail(req, res, next) {
  try {
    if (!isId(req.params.id)) {
      return res.status(400).json({ status: 'fail', message: 'ID transaksi tidak valid' });
    }
    const data = await service.detail(req.user, req.params.id);
    if (!data) {
      return res.status(404).json({ status: 'fail', message: 'Transaksi tidak ditemukan' });
    }
    res.json({ status: 'success', data });
  } catch (err) {
    handle(err, res, next);
  }
}

async function cancel(req, res, next) {
  try {
    if (!isId(req.params.id)) {
      return res.status(400).json({ status: 'fail', message: 'ID transaksi tidak valid' });
    }
    const { error, value } = cancelSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ status: 'fail', message: error.details[0].message });
    }
    const data = await service.cancel(req.user, req.params.id, value.reason);
    res.json({ status: 'success', data });
  } catch (err) {
    handle(err, res, next);
  }
}

module.exports = { create, list, detail, cancel };