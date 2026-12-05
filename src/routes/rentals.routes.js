const express = require('express');
const { authenticate } = require('../middleware/auth');
const rentalsController = require('../controllers/rentals.controller');

const router = express.Router();

router.post('/:id/end', authenticate, rentalsController.endRental);
router.get('/history', authenticate, rentalsController.getRentalHistory);

module.exports = router;