
const express = require('express');
const authRoutes = require('./auth.routes');
const userRoutes = require('./user.routes');
const router = express.Router();

router.use('/auth', authRoutes);
router.use('/users', userRoutes);

router.get("/health", (req, res) => {
  res.json({
    success: true,
    message: "API is working",
  });
});
router.use("/stations", require("./stations"));
router.use("/auth", require("./auth.routes"));

module.exports = router;