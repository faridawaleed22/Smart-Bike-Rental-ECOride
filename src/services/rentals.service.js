const pool = require('../config/db');
const pricingService = require('./pricing.service');
const bikeService = require('./bikes.service');

function createHttpError(status, message) {
    const error = new Error(message);
    error.status = status;
    return error;
}

// End an active rental
async function endRental(rentalID, riderID, endStationID) {
    const client = await pool.connect();

    let transactionStarted = false;

    try {
        await client.query('BEGIN');
        transactionStarted = true;

        // 1. Find the active rental belonging to the rider
        const rentalResult = await client.query(
            `SELECT *
             FROM rentals
             WHERE rentalID = $1
               AND riderID = $2
               AND status = 'active'
               AND endTime IS NULL
             `,
            [rentalID, riderID]
        );

        if (rentalResult.rows.length === 0) {
            throw createHttpError(404, 'Active rental not found');
        }

        const rental = rentalResult.rows[0];

        // 2. Lock the bike row
        const bikeResult = await client.query(
            `SELECT bikeID, status, lock_state
             FROM bikes
             WHERE bikeID = $1
             FOR UPDATE`,
            [rental.bikeid]
        );

        if (bikeResult.rows.length === 0) {
            throw createHttpError(404, 'Bike not found');
        }

        // Lock bike before rental, matching start/report operations.
        const lockedRental = await client.query(
            `SELECT rentalid FROM rentals WHERE rentalid=$1 AND riderid=$2
             AND bikeid=$3 AND status='active' AND endtime IS NULL FOR UPDATE`,
            [rentalID, riderID, rental.bikeid]
        );
        if (!lockedRental.rows[0]) throw createHttpError(404, 'Active rental not found');
        if (!['rented', 'maintenance', 'out_of_service'].includes(bikeResult.rows[0].status)) {
            throw createHttpError(409, 'Bike state does not match an active rental');
        }

        // 3. Check if the ending station exists
        const stationResult = await client.query(
            `SELECT stationID
             FROM stations
             WHERE stationID = $1`,
            [endStationID]
        );

        if (stationResult.rows.length === 0) {
            throw createHttpError(404, 'Ending station not found');
        }

        // 4. Find an available dock at the ending station
        const dockResult = await client.query(
            `SELECT dockID
             FROM docks
             WHERE stationID = $1
               AND status = 'available'
               AND bikeID IS NULL
             LIMIT 1
             FOR UPDATE`,
            [endStationID]
        );

        if (dockResult.rows.length === 0) {
            throw createHttpError(
                400,
                'No available dock at the ending station'
            );
        }

        const dockID = dockResult.rows[0].dockid;

        // 5. Calculate end time and duration in whole minutes
        const durationResult = await client.query(
            `SELECT
                NOW() AS endtime,
                CEIL(
                    EXTRACT(EPOCH FROM (NOW() - $1)) / 60
                )::INTEGER AS duration`,
            [rental.starttime]
        );

        const endTime = durationResult.rows[0].endtime;
        const usageDuration = Number(durationResult.rows[0].duration);

        // 6. Calculate cost using Marly's Pricing Service
        const totalCost = await pricingService.calculateCost(
            Number(rental.pricingid),
            usageDuration,
            client
        );

        // 7. Update rental information
        const updateRentalResult = await client.query(
            `UPDATE rentals
             SET endTime = $1,
                 endStationID = $2,
                 usageDuration = $3,
                 totalCost = $4,
                 status = 'completed'
             WHERE rentalID = $5
             RETURNING *`,
            [
                endTime,
                endStationID,
                usageDuration,
                totalCost,
                rentalID
            ]
        );

        // Safety restrictions survive return; returning is allowed for restricted riders.
        const previousStatus = bikeResult.rows[0].status;
        const unsafe = await bikeService.hasUnresolvedSafetyIssues(rental.bikeid, client);
        const nextStatus = previousStatus === 'out_of_service' ? 'out_of_service'
            : previousStatus === 'maintenance' || unsafe ? 'maintenance' : 'available';
        await bikeService.updateBikeStatus(rental.bikeid, nextStatus, client);

        // 9. Assign the bike to the ending dock
        const updateDockResult = await client.query(
            `UPDATE docks
             SET bikeID = $1,
                 status = 'occupied'
             WHERE dockID = $2
               AND status = 'available'
               AND bikeID IS NULL
             RETURNING dockID`,
            [rental.bikeid, dockID]
        );

        if (updateDockResult.rowCount === 0) {
            throw createHttpError(409, 'Dock is no longer available');
        }

        // 10. Commit all database changes
        await client.query('COMMIT');
        transactionStarted = false;

        return updateRentalResult.rows[0];

    } catch (error) {

        // Safely rollback if transaction started
        if (transactionStarted) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                console.error('Rental rollback failed:', rollbackError);
                error.rollbackError = rollbackError;
            }
        }

        throw error;

    } finally {
        client.release();
    }
}

// Get rental history for a rider
async function getRentalHistory(riderID) {
    const result = await pool.query(
        `SELECT
            r.*,
            b.qrcode,
            s1.stationName AS startStationName,
            s2.stationName AS endStationName,
            p.planType,
            p.price
         FROM rentals r
         JOIN bikes b ON r.bikeID = b.bikeID
         JOIN stations s1 ON r.startStationID = s1.stationID
         LEFT JOIN stations s2 ON r.endStationID = s2.stationID
         JOIN pricing_plans p ON r.pricingID = p.pricingID
         WHERE r.riderID = $1
         ORDER BY r.startTime DESC`,
        [riderID]
    );

    return result.rows;
}

module.exports = {
    endRental,
    getRentalHistory
};