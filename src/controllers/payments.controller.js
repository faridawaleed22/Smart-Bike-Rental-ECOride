
const paymentService = require('../services/payments.service');

async function create(req, res, next) {
  try {
    const result = await paymentService.makePayment(
      req.user.id,
      req.body?.rentalId,
      req.body?.simulate
    );

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

async function getByRental(req, res, next) {
  try {
    const payments = await paymentService.getPayments(
      req.user.id,
      req.params.rentalId
    );

    res.status(200).json(payments);
  } catch (err) {
    next(err);
  }
}

module.exports = { create, getByRental };
