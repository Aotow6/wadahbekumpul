const service = require('../services/menu.service');
const { createMenuSchema } = require('../validators/menu.validator');

async function list(req, res, next) {
  try {
    res.json({ status: 'success', data: await service.list() });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const { error, value } = createMenuSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ status: 'fail', message: error.details[0].message });
    }
    const id = await service.create(value);
    const menu = (await service.list()).find((m) => m.id === id);
    res.status(201).json({ status: 'success', data: menu });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ status: 'fail', message: 'Nama menu atau bahan resep duplikat' });
    }
    if (err.code === '23503') {
      return res.status(400).json({ status: 'fail', message: 'Ada bahan resep yang tidak ditemukan' });
    }
    next(err);
  }
}

module.exports = { list, create };