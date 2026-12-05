
const express = require('express');
const router = express.Router();

const { authenticate, authorize } = require('../middleware/auth');
const deviceAuth = require('../middleware/deviceAuth');
const bikeController = require('../controllers/bike.controller');

// Create a bike (admin only)
router.post(
  '/',
  authenticate,
  authorize('admin'),
  bikeController.create
);

// Update bike status (admin only)
router.patch(
  '/:id/status',
  authenticate,
  authorize('admin'),
  bikeController.updateStatus
);

router.post('/:id/unlock', authenticate, bikeController.unlock);
router.get('/:id/lock-status', deviceAuth, bikeController.getLockStatus);
router.post('/:id/location', deviceAuth, bikeController.reportLocation);
router.get('/:id/location', authenticate, bikeController.getLocation);

module.exports = router;
