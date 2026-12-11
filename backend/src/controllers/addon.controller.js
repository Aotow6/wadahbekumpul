const service = require('../services/addon.service');
const { setRecipeSchema, saveAddonSchema } = require('../validators/addon.validator');

function handleSaveError(err, res, next) {
  if (err.status) {
    return res.status(err.status).json({ status: 'fail', message: err.message });
  }
  if (err.code === '23503') {
    return res.status(400).json({ status: 'fail', message: 'Ada bahan resep yang tidak ditemukan' });
  }
  if (err.code === '23505') {
    return res.status(409).json({ status: 'fail', message: 'Nama add-on sudah digunakan' });
  }
  return next(err);
}

async function list(req, res, next) {
  try {
    let data = await service.list();
    if (req.user.role !== 'admin') {
      data = data.map(({ id, name, price, menu_category }) => ({
        id,
        name,
        price,
        menu_category,
      }));
    }
    res.json({ status: 'success', data });
  } catch (err) {
    next(err);
  }
}

async function getOne(req, res, next) {
  try {
    if (!/^\d+$/.test(req.params.id)) {
      return res.status(400).json({ status: 'fail', message: 'ID add-on tidak valid' });
    }
    const data = await service.getOne(Number(req.params.id));
    if (!data) {
      return res.status(404).json({ status: 'fail', message: 'Add-on tidak ditemukan' });
    }
    res.json({ status: 'success', data });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const { error, value } = saveAddonSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ status: 'fail', message: error.details[0].message });
    }
    const id = await service.save(null, value);
    res.status(201).json({ status: 'success', data: await service.getOne(id) });
  } catch (err) {
    handleSaveError(err, res, next);
  }
}

async function update(req, res, next) {
  try {
    if (!/^\d+$/.test(req.params.id)) {
      return res.status(400).json({ status: 'fail', message: 'ID add-on tidak valid' });
    }
    const { error, value } = saveAddonSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ status: 'fail', message: error.details[0].message });
    }
    await service.save(Number(req.params.id), value);
    res.json({ status: 'success', data: await service.getOne(Number(req.params.id)) });
  } catch (err) {
    handleSaveError(err, res, next);
  }
}

async function setRecipe(req, res, next) {
  try {
    if (!/^\d+$/.test(req.params.id)) {
      return res.status(400).json({ status: 'fail', message: 'ID tambahan tidak valid' });
    }
    const { error, value } = setRecipeSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ status: 'fail', message: error.details[0].message });
    }
    await service.setRecipe(Number(req.params.id), value.recipe);
    const addon = (await service.list()).find((a) => a.id === Number(req.params.id));
    res.json({ status: 'success', data: addon });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ status: 'fail', message: err.message });
    }
    if (err.code === '23503') {
      return res.status(400).json({ status: 'fail', message: 'Ada bahan resep yang tidak ditemukan' });
    }
    next(err);
  }
}

module.exports = { list, getOne, create, update, setRecipe };