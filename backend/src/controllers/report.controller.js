const service = require('../services/report.service');
const {
  summaryQuerySchema,
  usageQuerySchema,
  predictionQuerySchema,
  predictionHistoryQuerySchema,
} = require('../validators/report.validator');
const { handleError, validate } = require('../utils/http');

async function summary(req, res, next) {
  try {
    const v = validate(summaryQuerySchema, req.query, res);
    if (!v) return;
    res.json({ status: 'success', data: await service.summary(v) });
  } catch (err) {
    handleError(err, res, next);
  }
}

async function analytics(req, res, next) {
  try {
    const v = validate(summaryQuerySchema, req.query, res);
    if (!v) return;
    res.json({ status: 'success', data: await service.analytics(v) });
  } catch (err) {
    handleError(err, res, next);
  }
}

async function ingredientUsage(req, res, next) {
  try {
    const v = validate(usageQuerySchema, req.query, res);
    if (!v) return;
    res.json({ status: 'success', data: await service.ingredientUsage(v) });
  } catch (err) {
    handleError(err, res, next);
  }
}

async function prediction(req, res, next) {
  try {
    const v = validate(predictionQuerySchema, req.query, res);
    if (!v) return;
    res.json({ status: 'success', data: await service.prediction(v) });
  } catch (err) {
    handleError(err, res, next);
  }
}

async function predictionHistory(req, res, next) {
  try {
    const v = validate(predictionHistoryQuerySchema, req.query, res);
    if (!v) return;
    res.json({ status: 'success', data: await service.predictionHistory(v) });
  } catch (err) {
    handleError(err, res, next);
  }
}

module.exports = { summary, analytics, ingredientUsage, prediction, predictionHistory };