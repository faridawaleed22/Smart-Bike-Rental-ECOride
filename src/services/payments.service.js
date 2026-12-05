
const pool = require('../config/db');

function httpError(message, status) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function validId(id) {
  return /^\d+$/.test(String(id)) &&
    Number(id) > 0 &&
    Number(id) <= 2147483647;
}

async function makePayment(riderId, rentalId, simulate) {
  if (!validId(riderId) || !validId(rentalId)) {
    throw httpError('Invalid rider or rental ID', 400);
  }

  if (
    process.env.PAYMENT_MODE !== 'mock' ||
    process.env.NODE_ENV === 'production' ||
    simulate !== true
  ) {
    throw httpError(
      'Only simulated development payments are supported',
      400
    );
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const rental = await client.query(
      `SELECT rentalid, riderid, status, totalcost
       FROM rentals
       WHERE rentalid = $1 AND riderid = $2
       FOR UPDATE`,
      [rentalId, riderId]
    );

    if (rental.rows.length === 0) {
      throw httpError('Rental not found', 404);
    }

    const ride = rental.rows[0];

    if (ride.status !== 'completed') {
      throw httpError('Rental must be completed first', 409);
    }

    if (ride.totalcost === null) {
      throw httpError('Rental cost is not calculated', 409);
    }

    const existing = await client.query(
      `SELECT paymentid
       FROM payments
       WHERE rentalid = $1
       AND paymentstatus IN ('Completed', 'Pending')`,
      [rentalId]
    );

    if (existing.rows.length > 0) {
      throw httpError(
        'Payment already completed or pending',
        409
      );
    }

    const { rows } = await client.query(
      `INSERT INTO payments
        (rentalid, amount, paymentstatus)
       VALUES ($1, $2, 'Completed')
       RETURNING paymentid, rentalid, amount,
                 paymentstatus, paymenttime`,
      [rentalId, ride.totalcost]
    );

    await client.query('COMMIT');

    return {
      message: 'Simulated payment completed successfully',
      simulated: true,
      payment: rows[0]
    };

  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function getPayments(riderId, rentalId) {
  if (!validId(riderId) || !validId(rentalId)) {
    throw httpError('Invalid rider or rental ID', 400);
  }

  const { rows } = await pool.query(
    `SELECT p.paymentid, p.rentalid, p.amount,
            p.paymentstatus, p.paymenttime
     FROM rentals r
     LEFT JOIN payments p ON p.rentalid = r.rentalid
     WHERE r.rentalid = $1 AND r.riderid = $2
     ORDER BY p.paymentid`,
    [rentalId, riderId]
  );

  if (rows.length === 0) {
    throw httpError('Rental not found', 404);
  }

  return rows.filter(row => row.paymentid !== null);
}

module.exports = { makePayment, getPayments };
