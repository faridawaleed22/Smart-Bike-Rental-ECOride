const pool = require('../config/db');

function createHttpError(status, message) {
    const error = new Error(message);
    error.status = status;
    return error;
}

async function endRental(rentalID, riderID, endStationID) {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        // Check if the rental exists and belongs to the rider
        const rentalResult = await client.query(
            `SELECT *
             FROM rentals
             WHERE rentalID = $1 AND riderID = $2
             FOR UPDATE`,
            [rentalID, riderID]
        );

        if (rentalResult.rows.length === 0) {
            throw createHttpError(404, 'Rental not found');
        }

        const rental = rentalResult.rows[0];

        if (rental.status !== 'active') {
            throw createHttpError(400, 'Rental is not active');
        }

        // Check if the ending station exists
        const stationResult = await client.query(
            `SELECT stationID
             FROM stations
             WHERE stationID = $1`,
            [endStationID]
        );

        if (stationResult.rows.length === 0) {
            throw createHttpError(404, 'Ending station not found');
        }

        // Get the pricing plan
        const pricingResult = await client.query(
            `SELECT price
             FROM pricing_plans
             WHERE pricingID = $1`,
            [rental.pricingid]
        );

        if (pricingResult.rows.length === 0) {
            throw createHttpError(404, 'Pricing plan not found');
        }

        // Calculate duration in minutes
        const durationResult = await client.query(
            `SELECT CEIL(
                EXTRACT(EPOCH FROM (NOW() - $1)) / 60
             ) AS duration`,
            [rental.starttime]
        );

        const usageDuration = Number(durationResult.rows[0].duration);

        // Assumption: price is charged per minute
        const pricePerMinute = Number(pricingResult.rows[0].price);
        const totalCost = Number(
            (usageDuration * pricePerMinute).toFixed(2)
        );

        // Complete the rental
        const updateResult = await client.query(
            `UPDATE rentals
             SET endTime = NOW(),
                 endStationID = $1,
                 usageDuration = $2,
                 totalCost = $3,
                 status = 'completed'
             WHERE rentalID = $4
             RETURNING *`,
            [endStationID, usageDuration, totalCost, rentalID]
        );

        // Make the bike available again
        await client.query(
            `UPDATE bikes
             SET status = 'available'
             WHERE bikeID = $1`,
            [rental.bikeid]
        );

        await client.query('COMMIT');

        return updateResult.rows[0];

    } catch (error) {
        await client.query('ROLLBACK');
        throw error;

    } finally {
        client.release();
    }
}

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