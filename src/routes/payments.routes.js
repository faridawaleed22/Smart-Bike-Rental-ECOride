
const express = require('express');
const router = express.Router();

const {
  authenticate,
  authorize
} = require('../middleware/auth');

const controller = require('../controllers/payments.controller');

router.post(
  '/',
  authenticate,
  authorize('rider'),
  controller.create
);

router.get(
  '/:rentalId',
  authenticate,
  authorize('rider'),
  controller.getByRental
);

module.exports = router;
