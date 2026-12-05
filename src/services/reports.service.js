const pool = require('../config/db');

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function positiveId(value, field) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw httpError(400, `Invalid ${field}`);
  }
  return id;
}

async function createReport(riderId, { bikeId, rentalId, description, issueType } = {}) {
  const validRiderId = positiveId(riderId, 'rider ID');
  const validBikeId = positiveId(bikeId, 'bike ID');
  const validRentalId = rentalId === undefined || rentalId === null || rentalId === ''
    ? null
    : positiveId(rentalId, 'rental ID');

  if (typeof description !== 'string' || description.trim() === '') {
    throw httpError(400, 'description is required');
  }

  const bike = await pool.query('SELECT bikeid FROM bikes WHERE bikeid = $1', [validBikeId]);
  if (bike.rowCount === 0) throw httpError(404, 'Bike not found');

  if (validRentalId !== null) {
    const rental = await pool.query(
      'SELECT rentalid FROM rentals WHERE rentalid = $1 AND riderid = $2',
      [validRentalId, validRiderId]
    );
    if (rental.rowCount === 0) throw httpError(404, 'Rental not found');
  }

  const { rows } = await pool.query(
    `INSERT INTO issues (riderid, bikeid, rentalid, issuetype, description, status)
     VALUES ($1, $2, $3, $4, $5, 'open')
     RETURNING issueid, riderid, bikeid, rentalid, issuetype, description, status`,
    [validRiderId, validBikeId, validRentalId, issueType?.trim() || 'Damage report', description.trim()]
  );
  return rows[0];
}

async function listReports() {
  const { rows } = await pool.query(
    `SELECT i.issueid, i.issuetype, i.description, i.status,
            i.rentalid, i.bikeid, i.riderid, i.handledbyadminid,
            r.fullname AS rider_name, b.qrcode
     FROM issues i
     JOIN riders r ON r.riderid = i.riderid
     JOIN bikes b ON b.bikeid = i.bikeid
     ORDER BY i.issueid DESC`
  );
  return rows;
}

async function getAdminStats() {
  const { rows } = await pool.query(
    `SELECT
       (SELECT COUNT(*)::int FROM bikes) AS total_bikes,
       (SELECT COUNT(*)::int FROM bikes WHERE status = 'available') AS available_bikes,
       (SELECT COUNT(*)::int FROM rentals WHERE status = 'active') AS active_rentals,
       (SELECT COUNT(*)::int FROM issues WHERE status = 'open') AS open_issues`
  );
  return rows[0];
}

module.exports = { createReport, listReports, getAdminStats };
