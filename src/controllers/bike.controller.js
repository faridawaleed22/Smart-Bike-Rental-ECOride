
const bikeService = require('../services/bike.service');

async function create(req, res, next) {
  try {
    const result = await bikeService.createBike(req.body || {});

    res.status(201).json({
      success: true,
      message: 'Bike created successfully',
      data: result
    });
  } catch (err) {
    next(err);
  }
}

async function updateStatus(req, res, next) {
  try {
    const bike = await bikeService.updateBikeStatus(
      req.params.id,
      req.body?.status
    );

    res.status(200).json({
      success: true,
      message: 'Bike status updated successfully',
      data: bike
    });
  } catch (err) {
    next(err);
  }
}

async function unlock(req, res, next) {
  try {
    const result = await bikeService.unlockAndStartTrip(
      req.params.id,
      req.user.id,
      req.body?.qrPayload
    );

    res.status(201).json({
      success: true,
      data: result
    });
  } catch (err) {
    next(err);
  }
}

async function getLockStatus(req, res, next) {
  try {
    res.json({
      success: true,
      data: await bikeService.getLockStatus(req.params.id)
    });
  } catch (err) {
    next(err);
  }
}

async function reportLocation(req, res, next) {
  try {
    const location = await bikeService.updateLocation(
      req.params.id,
      req.body
    );

    res.json({
      success: true,
      data: location
    });
  } catch (err) {
    next(err);
  }
}

async function getLocation(req, res, next) {
  try {
    res.json({
      success: true,
      data: await bikeService.getLocation(req.params.id)
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  create,
  updateStatus,
  unlock,
  getLockStatus,
  reportLocation,
  getLocation
};
