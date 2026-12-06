
const pool = require('../config/db');
const crypto = require('crypto');
const penaltiesService = require('./penalties.service');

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
  const isValid =
    (typeof value === 'number' && Number.isInteger(value)) ||
    (typeof value === 'string' && /^\d+$/.test(value));

  const number = Number(value);

  if (
    !isValid ||
    !Number.isSafeInteger(number) ||
    number <= 0 ||
    number > 2147483647
  ) {
    throw createHttpError(400, `Invalid ${fieldName}`);
  }

  return number;
}

// Caller holds the bike lock before checking or changing availability.
async function hasUnresolvedSafetyIssues(bikeId, db = pool) {
  const result = await db.query(`SELECT EXISTS (
    SELECT 1 FROM issues WHERE bikeid=$1
      AND (LOWER(TRIM(issuetype)) LIKE '%damage%'
        OR LOWER(TRIM(issuetype)) LIKE '%maintenance%')
      AND status IN ('open','in_progress')
  ) AS unsafe`, [bikeId]);
  return result.rows[0].unsafe;
}

/**
 * Generate a unique QR payload and create a bike.
 * POST /api/bikes
 */
async function createBike(data = {}) {
  const companyId = validatePositiveId(
    data.companyid ?? data.companyId,
    'company ID'
  );

  // Retry in the extremely unlikely event of a QR collision.
  for (let attempt = 0; attempt < 5; attempt++) {
    const qrCode = `ECO-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;

    try {
      const { rows } = await pool.query(
        `INSERT INTO bikes (companyid, qrcode, status, lock_state)
         VALUES ($1, $2, 'available', 'LOCKED')
         RETURNING bikeid, companyid, qrcode, status, lock_state`,
        [companyId, qrCode]
      );

      return rows[0];
    } catch (err) {
      if (err.code === '23505' && attempt < 4) {
        continue;
      }

      if (err.code === '23503') {
        throw createHttpError(400, 'Company does not exist');
      }

      throw err;
    }
  }

  throw createHttpError(500, 'Could not generate a unique bike QR code');
}

/**
 * Unlock bike and start a new rental.
 * POST /api/bikes/:id/unlock
 */
/**
 * Generate a unique QR payload and create a bike.
 * POST /api/bikes
 */
async function createBike(data = {}) {
  const companyId = validatePositiveId(
    data.companyid ?? data.companyId,
    'company ID'
  );

  // Retry in the extremely unlikely event of a QR collision.
  for (let attempt = 0; attempt < 5; attempt++) {
    const qrCode = `ECO-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;

    try {
      const { rows } = await pool.query(
        `INSERT INTO bikes (companyid, qrcode, status, lock_state)
         VALUES ($1, $2, 'available', 'LOCKED')
         RETURNING bikeid, companyid, qrcode, status, lock_state`,
        [companyId, qrCode]
      );

      return rows[0];
    } catch (err) {
      if (err.code === '23505' && attempt < 4) {
        continue;
      }

      if (err.code === '23503') {
        throw createHttpError(400, 'Company does not exist');
      }

      throw err;
    }
  }

  throw createHttpError(500, 'Could not generate a unique bike QR code');
}

/**
 * Unlock bike and start a new rental.
 * POST /api/bikes/:id/unlock
 */
async function unlockBikeAndStartRental(
  bikeId,
  riderId,
  qrPayload,
  pricingId = 1
) {
  const validBikeId = validatePositiveId(bikeId, 'bike ID');
  const validRiderId = validatePositiveId(riderId, 'rider ID');
  const validPricingId = validatePositiveId(pricingId, 'pricing ID');

  if (typeof qrPayload !== 'string' || !qrPayload.trim()) {
    throw createHttpError(400, 'qr_payload is required');
  }

  const client = await pool.connect();
  let transactionStarted = false;

  try {
    await client.query('BEGIN');
    transactionStarted = true;

    const bikeRes = await client.query(
      `SELECT *
       FROM bikes
       WHERE bikeid = $1
       FOR UPDATE`,
      [validBikeId]
    );

    const bike = bikeRes.rows[0];

    if (!bike) {
      throw createHttpError(404, 'Bike not found');
    }

    if (bike.qrcode !== qrPayload.trim()) {
      throw createHttpError(400, 'Invalid QR code');
    }

    if (bike.status !== 'available') {
      throw createHttpError(409, `Bike is currently ${bike.status}`);
    }

    await penaltiesService.assertCanStartRental(validRiderId, client);
    if (await hasUnresolvedSafetyIssues(validBikeId, client)) {
      throw createHttpError(409, 'Bike has unresolved safety issues');
    }

    const activeRentalRes = await client.query(
      `SELECT 1
       FROM rentals
       WHERE riderid = $1
         AND status = 'active'
         AND endtime IS NULL
       FOR UPDATE`,
      [validRiderId]
    );

    if (activeRentalRes.rowCount > 0) {
      throw createHttpError(409, 'You already have an active rental');
    }

    const dockRes = await client.query(
      `SELECT dockid, stationid
       FROM docks
       WHERE bikeid = $1
       FOR UPDATE`,
      [validBikeId]
    );

    const dock = dockRes.rows[0];

    if (!dock) {
      throw createHttpError(
        409,
        'Bike is not currently docked at a station'
      );
    }

    await client.query(
      `UPDATE docks
       SET bikeid = NULL,
           status = 'available'
       WHERE dockid = $1`,
      [dock.dockid]
    );

    await client.query(
      `UPDATE bikes
       SET status = 'rented',
           lock_state = 'UNLOCKED'
       WHERE bikeid = $1`,
      [validBikeId]
    );

    const rentalRes = await client.query(
      `INSERT INTO rentals
         (riderid, bikeid, pricingid, startstationid, starttime, status)
       VALUES ($1, $2, $3, $4, NOW(), 'active')
       RETURNING *`,
      [
        validRiderId,
        validBikeId,
        validPricingId,
        dock.stationid
      ]
    );

    await client.query('COMMIT');
    transactionStarted = false;

    return {
      rental: rentalRes.rows[0],
      lock: {
        command: 'UNLOCK',
        lock_state: 'UNLOCKED'
      }
    };
  } catch (err) {
    if (transactionStarted) {
      await client.query('ROLLBACK');
    }

    throw err;
  } finally {
    client.release();
  }
}

/**
 * Check current lock state.
 * GET /api/bikes/:id/lock-status
 */
async function getLockStatus(bikeId) {
  const validBikeId = validatePositiveId(bikeId, 'bike ID');

  const { rows } = await pool.query(
    `SELECT bikeid, lock_state
     FROM bikes
     WHERE bikeid = $1`,
    [validBikeId]
  );

  if (!rows[0]) {
    throw createHttpError(404, 'Bike not found');
  }

  return {
    bike_id: rows[0].bikeid,
    lock_state: rows[0].lock_state,
    command:
      rows[0].lock_state === 'UNLOCKED' ? 'unlock' : 'lock'
  };
}

/**
 * Update live GPS coordinates.
 * POST /api/bikes/:id/location
 */
async function updateBikeLocation(bikeId, { lat, lng } = {}) {
  const validBikeId = validatePositiveId(bikeId, 'bike ID');

  if (
    lat === undefined ||
    lat === null ||
    String(lat).trim() === '' ||
    lng === undefined ||
    lng === null ||
    String(lng).trim() === ''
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
    throw createHttpError(400, 'Invalid latitude or longitude');
  }

  const { rows } = await pool.query(
    `UPDATE bikes
     SET lat = $2,
         lng = $3,
         location_updated_at = NOW()
     WHERE bikeid = $1
     RETURNING bikeid, lat::float, lng::float, location_updated_at`,
    [validBikeId, latitude, longitude]
  );

  if (!rows[0]) {
    throw createHttpError(404, 'Bike not found');
  }

  return rows[0];
}

/**
 * Update bike status.
 * Accepts an optional PostgreSQL transaction client.
 * PATCH /api/bikes/:id/status
 */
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

    if (!bikeResult.rows[0]) {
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

    const hasActiveRental =
      rentalResult.rows[0].has_active_rental;

    if (hasActiveRental && status === 'available') {
      throw createHttpError(
        409,
        'Cannot make a bike available during an active rental'
      );
    }

    if (!hasActiveRental && status === 'rented') {
      throw createHttpError(
        409,
        'Cannot mark a bike as rented without an active rental'
      );
    }

    if (status === 'available' && await hasUnresolvedSafetyIssues(validBikeId, client)) {
      throw createHttpError(409, 'Cannot make this bike available while unresolved Damage or Maintenance issues exist');
    if (status === 'available') {
      const issueResult = await client.query(
        `SELECT EXISTS (
           SELECT 1
           FROM issues
           WHERE bikeid = $1
             AND (
               LOWER(TRIM(issuetype)) LIKE '%damage%'
               OR LOWER(TRIM(issuetype)) LIKE '%maintenance%'
             )
             AND status IN ('open', 'in_progress')
         ) AS has_unresolved_safety_issues`,
        [validBikeId]
      );

      if (issueResult.rows[0].has_unresolved_safety_issues) {
        throw createHttpError(
          409,
          'Cannot make this bike available while unresolved Damage or Maintenance issues exist'
        );
      }
    }

    const { rows } = await client.query(
      `UPDATE bikes
       SET status = $1::VARCHAR(50),
           lock_state = CASE
             WHEN $1::VARCHAR(50) = 'rented' THEN lock_state
             ELSE 'LOCKED'
           END
       WHERE bikeid = $2
       RETURNING bikeid, companyid, qrcode, status,
                 lock_state, lat, lng, location_updated_at`,
      [status, validBikeId]
    );

    return rows[0];
  };

  // Caller supplied a transaction client.
  // Caller owns BEGIN, COMMIT, ROLLBACK and release.
  if (db !== pool) {
    return update(db);
  }

  // No client supplied: manage our own transaction.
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

module.exports = {
  hasUnresolvedSafetyIssues,
  createBike,
  unlockBikeAndStartRental,
  getLockStatus,
  updateBikeLocation,
  updateBikeStatus
};
