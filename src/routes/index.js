const express = require("express");
const router = express.Router();

router.get("/health", (req, res) => {
  res.json({
    success: true,
    message: "API is working",
  });
});
router.use("/stations", require("./stations"));
router.use("/auth", require("./auth.routes"));
module.exports = router;