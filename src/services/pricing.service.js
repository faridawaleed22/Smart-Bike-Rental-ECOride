
const pool = require('../config/db');

function httpError(message, status) {
  const err = new Error(message);
  err.status = status;
  return err;
}

async function listPlans() {
  const { rows } = await pool.query(
    `SELECT pricingid, plantype, price
     FROM pricing_plans
     ORDER BY pricingid`
  );

  return rows;
}

async function setPlan(planType, price) {
  const type = String(planType).toLowerCase();

  if (!['hourly', 'daily', 'weekly', 'monthly'].includes(type)) {
    throw httpError('Invalid pricing plan', 400);
  }

  if (
    !['number', 'string'].includes(typeof price) ||
    !/^\d{1,8}(\.\d{1,2})?$/.test(String(price))
  ) {
    throw httpError('Invalid price', 400);
  }

  const updated = await pool.query(
    `UPDATE pricing_plans
     SET price = $1
     WHERE LOWER(plantype) = $2
     RETURNING pricingid, plantype, price`,
    [price, type]
  );

  if (updated.rows.length > 0) {
    return updated.rows[0];
  }

  const { rows } = await pool.query(
    `INSERT INTO pricing_plans (plantype, price)
     VALUES ($1, $2)
     ON CONFLICT (plantype)
     DO UPDATE SET price = EXCLUDED.price
     RETURNING pricingid, plantype, price`,
    [type, price]
  );

  return rows[0];
}

async function calculateCost(pricingId, durationMinutes, db = pool) {
  if (
    !Number.isInteger(pricingId) ||
    pricingId <= 0 ||
    pricingId > 2147483647 ||
    !Number.isInteger(durationMinutes) ||
    durationMinutes < 0
  ) {
    throw httpError('Invalid pricing ID or duration', 400);
  }
if (Number(durationMinutes) > 2147483647) {
    throw httpError('Rental duration is too large', 400);
}
  const { rows } = await db.query(
    `SELECT ROUND(
       price * $2::numeric /
       CASE LOWER(plantype)
         WHEN 'hourly' THEN 60
         WHEN 'daily' THEN 1440
         WHEN 'weekly' THEN 10080
         WHEN 'monthly' THEN 43200
       END, 2
     ) AS cost
     FROM pricing_plans
     WHERE pricingid = $1`,
    [pricingId, durationMinutes]
  );

  if (rows.length === 0) {
    throw httpError('Pricing plan not found', 404);
  }

  if (rows[0].cost === null) {
    throw httpError('Unsupported pricing plan', 400);
  }

  return rows[0].cost;
}

module.exports = {
  listPlans,
  setPlan,
  calculateCost
};
