const authService = require('../services/auth.service');
const { adminLoginSchema } = require('../validators/auth.validator');

async function adminLogin(req, res, next) {
  try {
    const { error, value } = adminLoginSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ status: 'fail', message: error.details[0].message });
    }
    const result = await authService.adminLogin(value.staff_id, value.pin);
    if (!result) {
      return res.status(401).json({ status: 'fail', message: 'PIN salah' });
    }
    res.json({ status: 'success', data: result });
  } catch (err) {
    next(err);
  }
}

module.exports = { adminLogin };