const express = require("express");
const router = express.Router();

router.get("/health", (req, res) => {
  res.json({
    success: true,
    message: "API is working",
  });
});

router.use("/auth", require("./auth.routes"));
router.use("/users", require("./user.routes"));
router.use("/stations", require("./stations"));
router.use("/notifications", require("./notifications.routes"));
router.use('/rentals', require('./rentals.routes'));
module.exports = router;