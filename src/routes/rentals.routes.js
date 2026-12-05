const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const rentalsController = require('../controllers/rentals.controller');

const router = express.Router();

router.post('/:id/end', authenticate, authorize('rider'), rentalsController.endRental);
router.get('/history', authenticate, authorize('rider'), rentalsController.getRentalHistory);

module.exports = router;