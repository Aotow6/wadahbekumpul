const service = require('../services/transaction.service');
const { createTransactionSchema } = require('../validators/transaction.validator');

async function create(req, res, next) {
  try {
    const { error, value } = createTransactionSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ status: 'fail', message: error.details[0].message });
    }
    const data = await service.create(req.user, value);
    res.status(201).json({ status: 'success', data });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ status: 'fail', message: err.message });
    }
    next(err);
  }
}

module.exports = { create };