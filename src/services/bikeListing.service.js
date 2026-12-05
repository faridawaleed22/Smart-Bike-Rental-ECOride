
const pool = require('../config/db');

async function listBikes({ status, stationId } = {}) {
  const validStatuses = [
    'available',
    'rented',
    'maintenance',
    'out_of_service'
  ];

  if (status !== undefined && !validStatuses.includes(status)) {
    const err = new Error('Invalid bike status');
    err.status = 400;
    throw err;
  }

  if (stationId !== undefined &&
      (typeof stationId !== 'string' ||
       !/^\d+$/.test(stationId) ||
       Number(stationId) <= 0 ||
       Number(stationId) > 2147483647)) {
    const err = new Error('Invalid station ID');
    err.status = 400;
    throw err;
  }

  let sql = `
    SELECT b.bikeid, b.companyid, b.status,
           d.dockid, s.stationid,
           s.stationname, s.location
    FROM bikes b
    LEFT JOIN docks d ON d.bikeid = b.bikeid
    LEFT JOIN stations s ON s.stationid = d.stationid
    WHERE 1 = 1
  `;

  const values = [];

  if (status !== undefined) {
    values.push(status);
    sql += ` AND b.status = $${values.length}`;
  }

  if (stationId !== undefined) {
    values.push(Number(stationId));
    sql += ` AND s.stationid = $${values.length}`;
  }

  sql += ' ORDER BY b.bikeid';

  const { rows } = await pool.query(sql, values);

  return rows;
}

module.exports = { listBikes };
