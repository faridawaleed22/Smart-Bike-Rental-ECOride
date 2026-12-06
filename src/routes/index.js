
const express = require('express');
const router = express.Router();

// Import API routes
const authRoutes = require('./auth.routes');
const userRoutes = require('./user.routes');
const bikeListingRoutes = require('./bikeListing.routes');
const bikeRoutes = require('./bikes.routes');
const pricingRoutes = require('./pricing.routes');
const paymentRoutes = require('./payments.routes');
const adminRoutes = require('./admin.routes');

// Authentication and user routes
router.use('/auth', authRoutes);
router.use('/users', userRoutes);

// Health check
router.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'API is working'
  });
});

// Bike routes
router.use('/bikes', bikeListingRoutes);
router.use('/bikes', bikeRoutes);

// Pricing and payments
router.use('/pricing-plans', pricingRoutes);
router.use('/payments', paymentRoutes);

// Stations, notifications and rentals
router.use('/stations', require('./stations'));
router.use('/notifications', require('./notifications.routes'));
router.use('/rentals', require('./rentals.routes'));

router.use('/admin', adminRoutes);
router.use('/reports', require('./reports.routes'));
router.use('/penalties', require('./penalties.routes'));
router.use('/issues', require('./issues.routes'));

module.exports = router;
