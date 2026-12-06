
const express = require('express');
const router = express.Router();

const bikeController = require('../controllers/bikes.controller');
const { authenticate, authorize } = require('../middleware/auth');
const deviceAuth = require('../middleware/deviceAuth');

// Admin creates a bike.
router.post(
  '/',
  authenticate,
  authorize('admin'),
  bikeController.createBike
);

// Rider unlocks a bike and starts a rental.
router.post(
  '/:id/unlock',
  authenticate,
  authorize('rider'),
  bikeController.unlockBike
);

// Admin updates bike status.
router.patch(
  '/:id/status',
  authenticate,
  authorize('admin'),
  bikeController.updateBikeStatus
);

// Hardware device endpoints protected by x-device-key.
router.get('/:id/lock-status', deviceAuth, bikeController.getLockStatus);
router.post('/:id/location', deviceAuth, bikeController.updateLocation);
router.get('/:id/location', authenticate, bikeController.getLocation);

module.exports = router;
