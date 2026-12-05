
const express = require('express');
const router = express.Router();

const { authenticate } = require('../middleware/auth');
const controller = require('../controllers/bikeListing.controller');

router.get('/', authenticate, controller.list);

module.exports = router;