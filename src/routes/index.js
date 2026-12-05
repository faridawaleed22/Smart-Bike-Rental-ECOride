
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
router.use("/notifications", require("./notifications.routes"));
router.use("/bikes", require("./bikes.routes"));
router.use('/rentals', require('./rentals.routes'));



module.exports = router;