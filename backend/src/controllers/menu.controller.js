const service = require('../services/menu.service');
const { createMenuSchema, updateMenuSchema } = require('../validators/menu.validator');
const { handleError, validate, isId } = require('../utils/http');

async function list(req, res, next) {
  try {
    let data = await service.list();
    if (req.user.role !== 'admin') {
      data = data.map(({ id, name, category, price, is_cup }) => ({ id, name, category, price, is_cup }));
    }
    res.json({ status: 'success', data });
  } catch (err) {
    next(err);
  }
}

async function getOne(req, res, next) {
  try {
    if (!isId(req.params.id)) {
      return res.status(400).json({ status: 'fail', message: 'ID menu tidak valid' });
    }
    const data = await service.getOne(req.params.id);
    if (!data) {
      return res.status(404).json({ status: 'fail', message: 'Menu tidak ditemukan' });
    }
    res.json({ status: 'success', data });
  } catch (err) {
    handleError(err, res, next);
  }
}

async function create(req, res, next) {
  try {
    const v = validate(createMenuSchema, req.body, res);
    if (!v) return;
    const id = await service.create(v);
    res.status(201).json({ status: 'success', data: await service.getOne(id) });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ status: 'fail', message: 'Nama menu atau bahan resep duplikat' });
    }
    if (err.code === '23503') {
      return res.status(400).json({ status: 'fail', message: 'Ada bahan resep yang tidak ditemukan' });
    }
    handleError(err, res, next);
  }
}

async function update(req, res, next) {
  try {
    if (!isId(req.params.id)) {
      return res.status(400).json({ status: 'fail', message: 'ID menu tidak valid' });
    }
    const v = validate(updateMenuSchema, req.body, res);
    if (!v) return;
    await service.update(req.params.id, v);
    res.json({ status: 'success', data: await service.getOne(req.params.id) });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ status: 'fail', message: 'Nama menu sudah ada' });
    }
    if (err.code === '23503') {
      return res.status(400).json({ status: 'fail', message: 'Ada bahan resep yang tidak ditemukan' });
    }
    handleError(err, res, next);
  }
}

module.exports = { list, getOne, create, update };
