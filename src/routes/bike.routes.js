
const express = require('express');
const router = express.Router();

const { authenticate, authorize } = require('../middleware/auth');
const deviceAuth = require('../middleware/deviceAuth');
const bikeController = require('../controllers/bike.controller');

// Create bike: admin only
router.post(
  '/',
  authenticate,
  authorize('admin'),
  bikeController.create
);

// Update bike status: admin only
router.patch(
  '/:id/status',
  authenticate,
  authorize('admin'),
  bikeController.updateStatus
);

// Unlock bike and start rental: rider only
router.post(
  '/:id/unlock',
  authenticate,
  authorize('rider'),
  bikeController.unlock
);

// Device lock status
router.get(
  '/:id/lock-status',
  deviceAuth,
  bikeController.getLockStatus
);

// Device GPS update
router.post(
  '/:id/location',
  deviceAuth,
  bikeController.reportLocation
);

// Retrieve bike location
router.get(
  '/:id/location',
  authenticate,
  bikeController.getLocation
);

module.exports = router;
