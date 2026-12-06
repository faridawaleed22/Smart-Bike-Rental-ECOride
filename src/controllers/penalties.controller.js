const service = require('../services/penalties.service');

async function create(req, res, next) {
  try {
    const data = await service.create(req.body, req.user);
    res.status(201).json({ success: true, data });
  } catch (error) { next(error); }
}

async function list(req, res, next) {
  try {
    const data = await service.list(req.user);
    res.status(200).json({ success: true, data });
  } catch (error) { next(error); }
}

async function getOne(req, res, next) {
  try {
    const data = await service.getOne(req.params.id, req.user);
    res.status(200).json({ success: true, data });
  } catch (error) { next(error); }
}

module.exports = { create, list, getOne };
