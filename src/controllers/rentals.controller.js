const rentalsService = require('../services/rentals.service');

async function endRental(req, res, next) {
    try {
        const rentalID = Number(req.params.id);
        const riderID = req.user.id;
        const { endStationID } = req.body;

        if (!Number.isInteger(rentalID) || rentalID <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid rental ID'
            });
        }

        if (
            !Number.isInteger(Number(endStationID)) ||
            Number(endStationID) <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: 'Valid endStationID is required'
            });
        }

        const rental = await rentalsService.endRental(
            rentalID,
            riderID,
            Number(endStationID)
        );

        return res.status(200).json({
            success: true,
            message: 'Rental completed successfully',
            data: rental
        });

    } catch (error) {
        next(error);
    }
}

async function getRentalHistory(req, res, next) {
    try {
        const riderID = req.user.id;

        const rentals = await rentalsService.getRentalHistory(riderID);

        return res.status(200).json({
            success: true,
            data: rentals
        });

    } catch (error) {
        next(error);
    }
}

module.exports = {
    endRental,
    getRentalHistory
};