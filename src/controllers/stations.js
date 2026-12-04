const stationService = require('../services/stations');

async function list(req, res, next) {
  try {
    res.json(await stationService.listWithAvailability());
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const station = await stationService.createStation(req.body);
    res.status(201).json(station);
  } catch (err) {
    next(err);
  }
}

module.exports = { list, create };