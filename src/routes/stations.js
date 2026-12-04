const router = require('express').Router();
const { authenticate, authorize } = require('../middleware/auth');
const ctrl = require('../controllers/stations');

router.get('/', authenticate, ctrl.list);
router.post('/', authenticate, authorize('admin'), ctrl.create);

module.exports = router;