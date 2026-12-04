const express = require('express');
const { authenticate } = require('../middleware/auth');
const userController = require('../controllers/user.controller');

const router = express.Router();

router.get('/me', authenticate, userController.getMe);
router.patch('/me', authenticate, userController.updateMe);
router.get('/me/stats', authenticate, userController.getMyStats);

module.exports = router;