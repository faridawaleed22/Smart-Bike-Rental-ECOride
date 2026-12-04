const pool = require('../config/db');

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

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

async function getMyStats({ id, role }) {
  if (role !== 'rider') {
    return {
      totalRentals: 0,
      completedRentals: 0,
      totalUsageMinutes: 0,
      totalSpent: 0,
    };
  }

  const { rows } = await pool.query(
    `SELECT
       COUNT(*)::int AS total_rentals,
       COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_rentals,
       COALESCE(SUM(usageduration), 0)::int AS total_usage_minutes,
       COALESCE(SUM(totalcost), 0)::float AS total_spent
     FROM rentals
     WHERE riderid = $1`,
    [id]
  );

  const s = rows[0];
  return {
    totalRentals: s.total_rentals,
    completedRentals: s.completed_rentals,
    totalUsageMinutes: s.total_usage_minutes,
    totalSpent: s.total_spent,
  };
}

module.exports = { getProfile, updateProfile, getMyStats };