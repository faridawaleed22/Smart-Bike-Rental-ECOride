
const pricingService = require('../services/pricing.service');

async function list(req, res, next) {
  try {
    const plans = await pricingService.listPlans();
    res.status(200).json(plans);
  } catch (err) {
    next(err);
  }
}

async function setPlan(req, res, next) {
  try {
    const plan = await pricingService.setPlan(
      req.params.planType,
      req.body?.price
    );

    res.status(200).json(plan);
  } catch (err) {
    next(err);
  }
}

module.exports = { list, setPlan };
