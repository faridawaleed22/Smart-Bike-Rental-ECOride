
const bikeService = require('../services/bikes.service');

/**
 * Create a bike and generate its QR code.
 * POST /api/bikes
 */
async function createBike(req, res, next) {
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

/**
 * Unlock bike and start a rental.
 * POST /api/bikes/:id/unlock
 */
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

/**
 * Get current smart-lock status.
 * GET /api/bikes/:id/lock-status
 */
async function getLockStatus(req, res, next) {
  try {
    const bikeId = Number(req.params.id);
    const result = await bikeService.getLockStatus(bikeId);

    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

/**
 * Read the latest bike GPS location.
 * GET /api/bikes/:id/location
 */
async function getLocation(req, res, next) {
  try {
    const bikeId = Number(req.params.id);
    const result = await bikeService.getBikeLocation(bikeId);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

/**
 * Update bike GPS location.
 * POST /api/bikes/:id/location
 */
async function updateLocation(req, res, next) {
  try {
    const bikeId = Number(req.params.id);
    const { lat, lng } = req.body;

    const result = await bikeService.updateBikeLocation(
      bikeId,
      { lat, lng }
    );

    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

/**
 * Update bike status.
 * PATCH /api/bikes/:id/status
 */
async function updateBikeStatus(req, res, next) {
  try {
    const bikeId = Number(req.params.id);
    const { status } = req.body;

    const result = await bikeService.updateBikeStatus(bikeId, status);

    res.status(200).json({
      success: true,
      message: 'Bike status updated successfully',
      data: result
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createBike,
  unlockBike,
  getLockStatus,
  getLocation,
  updateLocation,
  updateBikeStatus
};
