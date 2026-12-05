const bikeService = require('../services/bikes.service');

async function unlockBike(req, res, next) {
  try {
    const bikeId = Number(req.params.id);
    const riderId = req.user.id;
    const { qr_payload, pricing_id } = req.body;

    const result = await bikeService.unlockBikeAndStartRental(
      bikeId,
      riderId,
      qr_payload,
      pricing_id || 1
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

async function getLockStatus(req, res, next) {
  try {
    const bikeId = Number(req.params.id);
    const result = await bikeService.getLockStatus(bikeId);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

async function updateLocation(req, res, next) {
  try {
    const bikeId = Number(req.params.id);
    const { lat, lng } = req.body;

    const result = await bikeService.updateBikeLocation(bikeId, { lat, lng });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  unlockBike,
  getLockStatus,
  updateLocation
};
