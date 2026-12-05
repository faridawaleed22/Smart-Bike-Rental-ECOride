
const pool = require('../config/db');
const QRCode = require('qrcode');
const { randomUUID } = require('crypto');

const validStatuses = [
  'available',
  'rented',
  'maintenance',
  'out_of_service'
];

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function validatePositiveId(value, fieldName) {
  const isValidFormat =
    (typeof value === 'number' && Number.isInteger(value)) ||
    (typeof value === 'string' && /^\d+$/.test(value));

  const number = Number(value);

  if (
    !isValidFormat ||
    !Number.isSafeInteger(number) ||
    number <= 0 ||
    number > 2147483647
  ) {
    throw createHttpError(400, `Invalid ${fieldName}`);
  }

  return number;
}

// Create a new bike and generate its QR code.
async function createBike({ companyId } = {}) {
  const validCompanyId = validatePositiveId(companyId, 'company ID');

  const qrCode = `ECO-${randomUUID()}`;
  const qrImage = await QRCode.toDataURL(qrCode);

  const { rows } = await pool.query(
    `INSERT INTO bikes (companyid, qrcode, status)
     VALUES ($1, $2, $3)
     RETURNING bikeid, companyid, qrcode, status,
               lock_state, lat, lng, location_updated_at`,
    [validCompanyId, qrCode, 'available']
  );

  return {
    bike: rows[0],
    qrImage
  };
}

// Update bike status.
// Accepts an optional database client for shared transactions.
async function updateBikeStatus(bikeId, status, db = pool) {
  const validBikeId = validatePositiveId(bikeId, 'bike ID');

  if (!validStatuses.includes(status)) {
    throw createHttpError(400, 'Invalid bike status');
  }

  const update = async (client) => {
    const bikeResult = await client.query(
      `SELECT bikeid
       FROM bikes
       WHERE bikeid = $1
       FOR UPDATE`,
      [validBikeId]
    );

    if (bikeResult.rowCount === 0) {
      throw createHttpError(404, 'Bike not found');
    }

    const rentalResult = await client.query(
      `SELECT EXISTS (
         SELECT 1
         FROM rentals
         WHERE bikeid = $1
           AND status = 'active'
           AND endtime IS NULL
       ) AS has_active_rental`,
      [validBikeId]
    );

    const hasActiveRental = rentalResult.rows[0].has_active_rental;

    if (hasActiveRental && status !== 'rented') {
      throw createHttpError(
        409,
        'Cannot change bike status while it has an active rental'
      );
    }

    if (!hasActiveRental && status === 'rented') {
      throw createHttpError(
        409,
        'Cannot mark bike as rented without an active rental'
      );
    }

    const { rows } = await client.query(
      `UPDATE bikes
       SET status = $1
       WHERE bikeid = $2
       RETURNING bikeid, companyid, qrcode, status,
                 lock_state, lat, lng, location_updated_at`,
      [status, validBikeId]
    );

    return rows[0];
  };

  // Use an existing transaction without committing or rolling it back.
  if (db !== pool) {
    return update(db);
  }

  // Create and manage a transaction when called independently.
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const bike = await update(client);

    await client.query('COMMIT');

    return bike;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// Unlock a bike and start a rental.
async function unlockAndStartTrip(bikeId, riderId, qrPayload) {
  const validBikeId = validatePositiveId(bikeId, 'bike ID');
  const validRiderId = validatePositiveId(riderId, 'rider ID');

  if (typeof qrPayload !== 'string' || qrPayload.trim() === '') {
    throw createHttpError(400, 'qrPayload is required');
  }

  const client = await pool.connect();
  let inTransaction = false;

  try {
    await client.query('BEGIN');
    inTransaction = true;

    const bikeResult = await client.query(
      `SELECT bikeid, qrcode, status, lock_state
       FROM bikes
       WHERE bikeid = $1
       FOR UPDATE`,
      [validBikeId]
    );

    const bike = bikeResult.rows[0];

    if (!bike) {
      throw createHttpError(404, 'Bike not found');
    }

    if (bike.qrcode !== qrPayload.trim()) {
      throw createHttpError(400, 'Invalid QR code');
    }

    if (bike.status !== 'available') {
      throw createHttpError(409, `Bike is ${bike.status}`);
    }

    const activeRental = await client.query(
      `SELECT 1
       FROM rentals
       WHERE riderid = $1
         AND status = 'active'
         AND endtime IS NULL
       FOR UPDATE`,
      [validRiderId]
    );

    if (activeRental.rowCount > 0) {
      throw createHttpError(409, 'Rider already has an active rental');
    }

    const dockResult = await client.query(
      `SELECT dockid, stationid
       FROM docks
       WHERE bikeid = $1
         AND status = 'occupied'
       FOR UPDATE`,
      [validBikeId]
    );

    const dock = dockResult.rows[0];

    if (!dock) {
      throw createHttpError(
        409,
        'Bike is not assigned to an occupied dock'
      );
    }

    // TEMPORARY: Pricing selection must be coordinated with Marly.
    const pricingResult = await client.query(
      `SELECT pricingid
       FROM pricing_plans
       ORDER BY pricingid
       LIMIT 1`
    );

    const pricing = pricingResult.rows[0];

    if (!pricing) {
      throw createHttpError(409, 'No pricing plan is configured');
    }

    await client.query(
      `UPDATE bikes
       SET status = 'rented',
           lock_state = 'UNLOCKED'
       WHERE bikeid = $1`,
      [validBikeId]
    );

    await client.query(
      `UPDATE docks
       SET bikeid = NULL,
           status = 'available'
       WHERE dockid = $1`,
      [dock.dockid]
    );

    // TEMPORARY: Rental creation must be coordinated with Hager.
    const rentalResult = await client.query(
      `INSERT INTO rentals
         (riderid, bikeid, pricingid, startstationid, status)
       VALUES ($1, $2, $3, $4, 'active')
       RETURNING *`,
      [validRiderId, validBikeId, pricing.pricingid, dock.stationid]
    );

    await client.query('COMMIT');
    inTransaction = false;

    return {
      rental: rentalResult.rows[0],
      lock: { command: 'UNLOCK' }
    };
  } catch (err) {
    if (inTransaction) {
      await client.query('ROLLBACK');
    }

    throw err;
  } finally {
    client.release();
  }
}

// Retrieve lock status.
async function getLockStatus(bikeId) {
  const validBikeId = validatePositiveId(bikeId, 'bike ID');

  const { rows } = await pool.query(
    `SELECT bikeid, lock_state
     FROM bikes
     WHERE bikeid = $1`,
    [validBikeId]
  );

  if (rows.length === 0) {
    throw createHttpError(404, 'Bike not found');
  }

  return rows[0];
}

// Update bike GPS location.
async function updateLocation(bikeId, { lat, lng } = {}) {
  const validBikeId = validatePositiveId(bikeId, 'bike ID');

  if (
    lat === undefined || lat === null || String(lat).trim() === '' ||
    lng === undefined || lng === null || String(lng).trim() === ''
  ) {
    throw createHttpError(400, 'Latitude and longitude are required');
  }

  const latitude = Number(lat);
  const longitude = Number(lng);

  if (
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180
  ) {
    throw createHttpError(400, 'Latitude or longitude is out of range');
  }

  const { rows } = await pool.query(
    `UPDATE bikes
     SET lat = $2,
         lng = $3,
         location_updated_at = NOW()
     WHERE bikeid = $1
     RETURNING bikeid, lat, lng, location_updated_at`,
    [validBikeId, latitude, longitude]
  );

  if (rows.length === 0) {
    throw createHttpError(404, 'Bike not found');
  }

  return rows[0];
}

// Retrieve bike GPS location.
async function getLocation(bikeId) {
  const validBikeId = validatePositiveId(bikeId, 'bike ID');

  const { rows } = await pool.query(
    `SELECT bikeid, lat, lng, location_updated_at
     FROM bikes
     WHERE bikeid = $1`,
    [validBikeId]
  );

  if (rows.length === 0) {
    throw createHttpError(404, 'Bike not found');
  }

  return rows[0];
}

module.exports = {
  createBike,
  updateBikeStatus,
  unlockAndStartTrip,
  getLockStatus,
  updateLocation,
  getLocation
};
