const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const reportsController = require('../controllers/reports.controller');

const router = express.Router();

router.get(
  '/stats',
  authenticate,
  authorize('admin'),
  reportsController.stats
);

module.exports = router;
