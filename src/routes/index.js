
const express = require("express");
const router = express.Router();

const bikeListingRoutes = require("./bikeListing.routes");
const pricingRoutes = require("./pricing.routes");
const paymentRoutes = require("./payments.routes");

router.get("/health", (req, res) => {
  res.json({
    success: true,
    message: "API is working",
  });
});

router.use("/bikes", bikeListingRoutes);
router.use("/pricing-plans", pricingRoutes);
router.use("/payments", paymentRoutes);

module.exports = router;
