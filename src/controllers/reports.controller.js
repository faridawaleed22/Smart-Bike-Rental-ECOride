const reportsService = require('../services/reports.service');

async function create(req, res, next) {
  try {
    const report = await reportsService.createReport(req.user.id, req.body);
    res.status(201).json({ success: true, data: report });
  } catch (err) {
    next(err);
  }
}

async function list(req, res, next) {
  try {
    res.json({ success: true, data: await reportsService.listReports() });
  } catch (err) {
    next(err);
  }
}

async function stats(req, res, next) {
  try {
    res.json({ success: true, data: await reportsService.getAdminStats() });
  } catch (err) {
    next(err);
  }
}

module.exports = { create, list, stats };
