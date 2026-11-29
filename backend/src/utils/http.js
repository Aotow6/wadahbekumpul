function fail(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

const isId = (v) => /^\d+$/.test(v);

function handleError(err, res, next) {
  if (err.status) {
    return res.status(err.status).json({ status: 'fail', message: err.message });
  }
  if (err.code === '23503') {
    return res.status(400).json({ status: 'fail', message: 'Data terkait tidak ditemukan' });
  }
  if (err.code === '23505') {
    return res.status(409).json({ status: 'fail', message: 'Data sudah ada (nama duplikat)' });
  }
  next(err);
}

function validate(schema, data, res) {
  const { error, value } = schema.validate(data);
  if (error) {
    res.status(400).json({ status: 'fail', message: error.details[0].message });
    return null;
  }
  return value;
}

module.exports = { fail, handleError, validate, isId };
