
const express = require('express');
const router = express.Router();

const {
  authenticate,
  authorize
} = require('../middleware/auth');

const controller = require('../controllers/pricing.controller');

router.get('/', authenticate, controller.list);

router.put(
  '/:planType',
  authenticate,
  authorize('admin'),
  controller.setPlan
);

module.exports = router;
