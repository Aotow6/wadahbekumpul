const Joi = require('joi');

const dateStr = Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/);
const strictDateStr = dateStr.custom((value, helpers) => {
  const parsed = Date.parse(`${value}T00:00:00Z`);
  if (!Number.isFinite(parsed) || new Date(parsed).toISOString().slice(0, 10) !== value) {
    return helpers.error('date.format');
  }
  return value;
}).messages({ 'date.format': 'tanggal harus berupa tanggal kalender valid dengan format YYYY-MM-DD' });

const summaryQuerySchema = Joi.object({ from: dateStr, to: dateStr });
const usageQuerySchema = Joi.object({ date: dateStr });
const predictionQuerySchema = Joi.object({
  model: Joi.string().valid('ds', 'busy-hours').default('ds'),
  days: Joi.number().integer().min(1).max(14).default(7),
});
const predictionHistoryQuerySchema = Joi.object({
  from: strictDateStr.required(),
  to: strictDateStr.required(),
}).custom((value, helpers) => {
  const start = Date.parse(`${value.from}T00:00:00Z`);
  const end = Date.parse(`${value.to}T00:00:00Z`);
  const maxRange = 180 * 24 * 60 * 60 * 1000;
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start || end - start > maxRange) {
    return helpers.error('any.invalid');
  }
  return value;
}).messages({ 'any.invalid': '"from" dan "to" harus berurutan dengan rentang maksimal 180 hari' });

module.exports = {
  summaryQuerySchema,
  usageQuerySchema,
  predictionQuerySchema,
  predictionHistoryQuerySchema,
};