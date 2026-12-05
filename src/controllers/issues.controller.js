const service = require('../services/issues.service');

async function create(req, res, next) {
  try {
    const issue = await service.create(req.body, req.user);
    res.status(201).json({ success: true, data: issue });
  } catch (error) { next(error); }
}

async function list(req, res, next) {
  try {
    res.json({ success: true, data: await service.list(req.user) });
  } catch (error) { next(error); }
}

async function getOne(req, res, next) {
  try {
    res.json({ success: true, data: await service.getOne(req.params.id, req.user) });
  } catch (error) { next(error); }
}

async function updateStatus(req, res, next) {
  try {
    const issue = await service.updateStatus(req.params.id, req.body, req.user);
    res.json({ success: true, data: issue });
  } catch (error) { next(error); }
}

module.exports = { create, list, getOne, updateStatus };
