const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const controller = require('../controllers/penalties.controller');
const router = express.Router();

router.post('/', authenticate, authorize('admin'), controller.create);
router.get('/', authenticate, authorize('rider', 'admin'), controller.list);
router.get('/:id', authenticate, authorize('rider', 'admin'), controller.getOne);

module.exports = router;
