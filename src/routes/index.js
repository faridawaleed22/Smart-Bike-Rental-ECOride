
const express = require("express");
const router = express.Router();

// Import API routes
const authRoutes = require("./auth.routes");
const userRoutes = require("./user.routes");
const bikeListingRoutes = require("./bikeListing.routes");
const pricingRoutes = require("./pricing.routes");
const paymentRoutes = require("./payments.routes");

// Authentication and user routes
router.use("/auth", authRoutes);
router.use("/users", userRoutes);

// Health check
router.get("/health", (req, res) => {
  res.json({
    success: true,
    message: "API is working",
  });
});

// Bike listing, pricing and payments
router.use("/bikes", bikeListingRoutes);
router.use("/pricing-plans", pricingRoutes);
router.use("/payments", paymentRoutes);

// Stations, notifications and rentals
router.use("/stations", require("./stations"));
router.use("/notifications", require("./notifications.routes"));
router.use("/bikes", require("./bikes.routes"));
router.use('/rentals', require('./rentals.routes'));



module.exports = router;
router.use("/rentals", require("./rentals.routes"));

module.exports = router;
