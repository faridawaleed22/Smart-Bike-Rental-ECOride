const pool = require('../config/db');

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

const STATS_QUERY = `
  WITH rental_agg AS (
    SELECT
      COUNT(*) FILTER (WHERE r.status IN ('active', 'completed')) AS total_rentals,
      COUNT(*) FILTER (WHERE r.status = 'completed') AS completed_rentals,
      COALESCE(SUM(r.usageduration) FILTER (WHERE r.status = 'completed'), 0) AS total_usage_minutes,
      COALESCE(SUM(r.totalcost) FILTER (WHERE r.status = 'completed'), 0) AS rentals_cost
    FROM rentals r
    WHERE r.riderid = $1
  ),
  payment_agg AS (
    SELECT
      COALESCE(SUM(p.amount), 0) AS paid_amount
    FROM payments p
    JOIN rentals r ON r.rentalid = p.rentalid
    WHERE r.riderid = $1
      AND p.paymentstatus = 'Completed'
  )
  SELECT
    ra.total_rentals::int AS "totalRentals",
    ra.completed_rentals::int AS "completedRentals",
    ra.total_usage_minutes::numeric AS "totalUsageMinutes",
    CASE
      WHEN pa.paid_amount > 0 THEN pa.paid_amount::numeric
      ELSE ra.rentals_cost::numeric
    END AS "totalSpent",
    ROUND((ra.total_usage_minutes * 0.2)::numeric, 2) AS "km",
    ROUND((ra.total_usage_minutes * 0.2 * 120)::numeric, 1) AS "co2Grams",
    ROUND(((ra.total_usage_minutes * 0.2 * 120) / 1000)::numeric, 3) AS "co2Kg",
    ROUND((ra.total_usage_minutes * 5.5)::numeric, 1) AS "kcal"
  FROM rental_agg ra
  CROSS JOIN payment_agg pa;
`;

async function getProfile({ id, role }) {
  if (role === 'admin') {
    const { rows } = await pool.query(
      'SELECT adminid AS id, fullname, email FROM admins WHERE adminid = $1',
      [id]
    );
    if (!rows[0]) throw createHttpError(404, 'Admin not found');
    return { ...rows[0], role: 'admin' };
  }

  const { rows } = await pool.query(
    `SELECT riderid AS id, fullname, email, phonenumber, verificationstatus
     FROM riders
     WHERE riderid = $1`,
    [id]
  );
  if (!rows[0]) throw createHttpError(404, 'Rider not found');
  return { ...rows[0], role: 'rider' };
}

async function updateProfile({ id, role }, { fullName, phoneNumber }) {
  if (role === 'admin') {
    if (!fullName) {
      throw createHttpError(400, 'fullName is required');
    }
    const { rows } = await pool.query(
      `UPDATE admins
       SET fullname = $1
       WHERE adminid = $2
       RETURNING adminid AS id, fullname, email`,
      [fullName.trim(), id]
    );
    if (!rows[0]) throw createHttpError(404, 'Admin not found');
    return { ...rows[0], role: 'admin' };
  }

  const current = await getProfile({ id, role });
  const nextFullName = fullName !== undefined ? fullName.trim() : current.fullname;
  const nextPhone = phoneNumber !== undefined ? phoneNumber.trim() : current.phonenumber;

  if (!nextFullName || !nextPhone) {
    throw createHttpError(400, 'fullName and phoneNumber cannot be empty');
  }

  try {
    const { rows } = await pool.query(
      `UPDATE riders
       SET fullname = $1, phonenumber = $2
       WHERE riderid = $3
       RETURNING riderid AS id, fullname, email, phonenumber, verificationstatus`,
      [nextFullName, nextPhone, id]
    );
    return { ...rows[0], role: 'rider' };
  } catch (err) {
    if (err.code === '23505') {
      throw createHttpError(409, 'Phone number already in use');
    }
    if (err.code === '23514') {
      throw createHttpError(400, 'Invalid phoneNumber format');
    }
    throw err;
  }
}

async function getMyStats(userOrId) {
  const isObject = typeof userOrId === 'object' && userOrId !== null;
  const userId = isObject ? userOrId.id : userOrId;
  const role = isObject ? userOrId.role : 'rider';

  if (role && role !== 'rider') {
    return {
      totalRentals: 0,
      completedRentals: 0,
      totalUsageMinutes: 0,
      totalSpent: 0,
      km: 0,
      co2Grams: 0,
      co2Kg: 0,
        kcal: 0,
    };
  }

  const { rows } = await pool.query(STATS_QUERY, [userId]);
  const row = rows[0] || {};

  return {
    totalRentals: Number(row.totalRentals) || 0,
    completedRentals: Number(row.completedRentals) || 0,
    totalUsageMinutes: Number(row.totalUsageMinutes) || 0,
    totalSpent: Number(row.totalSpent) || 0,
    km: Number(row.km) || 0,
    co2Grams: Number(row.co2Grams) || 0,
    co2Kg: Number(row.co2Kg) || 0,
    kcal: Number(row.kcal) || 0,
  };
}

module.exports = { getProfile, updateProfile, getMyStats };