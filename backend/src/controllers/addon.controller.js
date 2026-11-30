const service = require('../services/addon.service');
const { setRecipeSchema } = require('../validators/addon.validator');

async function list(req, res, next) {
  try {
    let data = await service.list();
    if (req.user.role !== 'admin') {
      data = data.map(({ id, name, price }) => ({ id, name, price }));
    }
    res.json({ status: 'success', data });
  } catch (err) {
    next(err);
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

module.exports = { list, setRecipe };