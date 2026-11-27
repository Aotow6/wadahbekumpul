const staffService = require('../services/staff.service');

async function list(req, res, next) {
  try {
    const data = await staffService.getActiveStaff();
    res.json({ status: 'success', data });
  } catch (err) {
    next(err);
  }
}

module.exports = { list };