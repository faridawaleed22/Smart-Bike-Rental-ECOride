const router = require('express').Router();
const { authenticate, authorize } = require('../middleware/auth');
const controller = require('../controllers/reports.controller');

router.post('/', authenticate, controller.create);
router.get('/', authenticate, authorize('admin'), controller.list);

module.exports = router;
