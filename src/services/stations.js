const pool = require('../config/db');

async function listWithAvailability() {
  const { rows } = await pool.query(
    `SELECT s.stationid, s.stationname, s.location, s.dockcapacity,
            COUNT(b.bikeid) FILTER (WHERE UPPER(b.status) = 'AVAILABLE')::int AS available_bikes
     FROM stations s
     LEFT JOIN docks d ON d.stationid = s.stationid
     LEFT JOIN bikes b ON b.bikeid = d.bikeid
     GROUP BY s.stationid
     ORDER BY s.stationid`
  );
  return rows;
}

async function createStation({ stationname, location, dockcapacity }) {
  if (!stationname || !location || !Number.isInteger(dockcapacity) || dockcapacity <= 0) {
    const err = new Error('stationname, location and a positive integer dockcapacity are required');
    err.status = 400;
    throw err;
  }
  const { rows } = await pool.query(
    `INSERT INTO stations (stationname, location, dockcapacity)
     VALUES ($1, $2, $3)
     RETURNING stationid, stationname, location, dockcapacity`,
    [stationname, location, dockcapacity]
  );
  return rows[0];
}

module.exports = { listWithAvailability, createStation };