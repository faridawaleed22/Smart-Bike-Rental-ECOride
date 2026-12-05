
const bikeListingService = require('../services/bikeListing.service');

async function list(req, res, next) {
  try {
    const { status, stationId } = req.query;

    const bikes = await bikeListingService.listBikes({
      status,
      stationId
    });

    res.status(200).json(bikes);
  } catch (err) {
    next(err);
  }
}

module.exports = { list };
