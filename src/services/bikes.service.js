const pool = require('../config/db');

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

/**
 * 1. Unlock bike & start a new rental (POST /api/bikes/:id/unlock)
 */
async function unlockBikeAndStartRental(bikeId, riderId, qrPayload, pricingId = 1) {
  if (!qrPayload) {
    throw createHttpError(400, 'qr_payload is required');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Lock the bike row to prevent concurrent unlocks
    const bikeRes = await client.query(
      'SELECT * FROM bikes WHERE bikeid = $1 FOR UPDATE',
      [bikeId]
    );
    const bike = bikeRes.rows[0];
    if (!bike) {
      throw createHttpError(404, 'Bike not found');
    }

    // Verify QR code matches bikes.qrcode
    if (bike.qrcode !== qrPayload) {
      throw createHttpError(400, 'Invalid QR code');
    }

    // Verify bike is available (lowercase per CHECK constraint)
    if (bike.status !== 'available') {
      throw createHttpError(409, `Bike is currently ${bike.status}`);
    }

    // Ensure rider does not already have an active rental
    const activeRentalRes = await client.query(
      'SELECT 1 FROM rentals WHERE riderid = $1 AND endtime IS NULL',
      [riderId]
    );
    if (activeRentalRes.rowCount) {
      throw createHttpError(409, 'You already have an active rental');
    }

    // Find the station where this bike is currently docked (startStationID is NOT NULL)
    const dockRes = await client.query(
      'SELECT dockid, stationid FROM docks WHERE bikeid = $1 FOR UPDATE',
      [bikeId]
    );
    const dock = dockRes.rows[0];
    if (!dock) {
      throw createHttpError(409, 'Bike is not currently docked at a station');
    }

    // Free the dock slot
    await client.query(
      `UPDATE docks
       SET bikeid = NULL, status = 'available'
       WHERE dockid = $1`,
      [dock.dockid]
    );

    // Unlock the smart lock and mark bike as rented
    await client.query(
      `UPDATE bikes
       SET status = 'rented', lock_state = 'UNLOCKED'
       WHERE bikeid = $1`,
      [bikeId]
    );

    // Create the rental record
    const rentalRes = await client.query(
      `INSERT INTO rentals (riderid, bikeid, pricingid, startstationid, starttime, status)
       VALUES ($1, $2, $3, $4, NOW(), 'active')
       RETURNING *`,
      [riderId, bikeId, pricingId, dock.stationid]
    );

    await client.query('COMMIT');

    return {
      rental: rentalRes.rows[0],
      lock: {
        command: 'UNLOCK',
        lock_state: 'UNLOCKED'
      }
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * 2. Check current lock state (GET /api/bikes/:id/lock-status)
 */
async function getLockStatus(bikeId) {
  const { rows } = await pool.query(
    'SELECT bikeid, lock_state FROM bikes WHERE bikeid = $1',
    [bikeId]
  );

  if (!rows[0]) {
    throw createHttpError(404, 'Bike not found');
  }

  return {
    bike_id: rows[0].bikeid,
    lock_state: rows[0].lock_state,
    command: rows[0].lock_state === 'UNLOCKED' ? 'unlock' : 'lock'
  };
}

/**
 * 3. Update live GPS coordinates (POST /api/bikes/:id/location)
 */
async function updateBikeLocation(bikeId, { lat, lng }) {
  if (
    typeof lat !== 'number' ||
    typeof lng !== 'number' ||
    Number.isNaN(lat) ||
    Number.isNaN(lng) ||
    lat < -90 || lat > 90 ||
    lng < -180 || lng > 180
  ) {
    throw createHttpError(400, 'Invalid latitude or longitude');
  }

  const { rows } = await pool.query(
    `UPDATE bikes
     SET lat = $2, lng = $3, location_updated_at = NOW()
     WHERE bikeid = $1
     RETURNING bikeid, lat::float, lng::float, location_updated_at`,
    [bikeId, lat, lng]
  );

  if (!rows[0]) {
    throw createHttpError(404, 'Bike not found');
  }

  return rows[0];
}

module.exports = {
  unlockBikeAndStartRental,
  getLockStatus,
  updateBikeLocation
};
