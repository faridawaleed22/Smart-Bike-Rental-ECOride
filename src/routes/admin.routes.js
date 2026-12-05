const router = require('express').Router();
const { authenticate, authorize } = require('../middleware/auth');
const { stats } = require('../controllers/reports.controller');

router.get('/stats', authenticate, authorize('admin'), stats);

module.exports = router;
