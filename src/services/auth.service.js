const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');

const SALT_ROUNDS = 10;

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

async function registerRider({ fullName, email, password, phoneNumber }) {
  if (!fullName || !email || !password || !phoneNumber) {
    throw createHttpError(400, 'fullName, email, password, and phoneNumber are required');
  }

  const existing = await pool.query(
    'SELECT riderid FROM riders WHERE email = $1 OR phonenumber = $2',
    [email.trim().toLowerCase(), phoneNumber.trim()]
  );

  if (existing.rowCount > 0) {
    throw createHttpError(409, 'Email or phone number already exists');
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  const { rows } = await pool.query(
    `INSERT INTO riders (fullname, email, password, phonenumber, verificationstatus)
     VALUES ($1, $2, $3, $4, FALSE)
     RETURNING riderid, fullname, email, phonenumber, verificationstatus`,
    [fullName.trim(), email.trim().toLowerCase(), passwordHash, phoneNumber.trim()]
  );

  return rows[0];
}

async function login({ email, password }) {
  if (!email || !password) {
    throw createHttpError(400, 'email and password are required');
  }

  const normalizedEmail = email.trim().toLowerCase();

  // Check riders first
  const riderRes = await pool.query(
    'SELECT riderid AS id, fullname, email, password, phonenumber, verificationstatus FROM riders WHERE email = $1',
    [normalizedEmail]
  );

  let user = null;
  let role = null;

  if (riderRes.rowCount > 0) {
    user = riderRes.rows[0];
    role = 'rider';
  } else {
    // Check admins if not found in riders
    const adminRes = await pool.query(
      'SELECT adminid AS id, fullname, email, password FROM admins WHERE email = $1',
      [normalizedEmail]
    );
    if (adminRes.rowCount > 0) {
      user = adminRes.rows[0];
      role = 'admin';
    }
  }

  if (!user) {
    throw createHttpError(401, 'Invalid email or password');
  }

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    throw createHttpError(401, 'Invalid email or password');
  }

  const token = jwt.sign(
    { sub: user.id, role },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );

  return {
    token,
    user: {
      id: user.id,
      fullName: user.fullname,
      email: user.email,
      role,
    },
  };
}

module.exports = { registerRider, login };