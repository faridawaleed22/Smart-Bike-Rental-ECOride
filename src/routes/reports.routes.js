const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const controller = require('../controllers/reports.controller');
const router = express.Router();

router.post('/', authenticate, authorize('rider'), controller.create);
router.get('/', authenticate, authorize('rider', 'admin'), controller.list);
router.get('/:id', authenticate, authorize('rider', 'admin'), controller.getOne);
router.patch('/:id/status', authenticate, authorize('admin'), controller.updateStatus);

module.exports = router;
