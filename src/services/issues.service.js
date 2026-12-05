const pool = require('../config/db');

const columns = 'issueid, riderid, bikeid, rentalid, handledbyadminid, issuetype, description, status';
const statuses = ['open', 'in_progress', 'resolved'];

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function positiveId(value, name) {
  if (!['string', 'number'].includes(typeof value) ||
      !/^[1-9][0-9]*$/.test(String(value))) {
    throw httpError(400, `${name} must be a positive integer`);
  }
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id > 2147483647) {
    throw httpError(400, `${name} is out of range`);
  }
  return id;
}

function actor(user) {
  if (!user || !['rider', 'admin'].includes(user.role)) {
    throw httpError(403, 'Forbidden: insufficient role');
  }
  return { id: positiveId(user.id, 'User ID'), role: user.role };
}

function bodyObject(body, allowed) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw httpError(400, 'A JSON object is required');
  }
  if (Object.keys(body).some(key => !allowed.includes(key))) {
    throw httpError(400, 'Request contains unsupported fields');
  }
}

async function create(body, user) {
  const current = actor(user);
  if (current.role !== 'rider') throw httpError(403, 'Only riders can report issues');
  bodyObject(body, ['bikeID', 'rentalID', 'issueType', 'description']);
  const bikeID = positiveId(body.bikeID, 'bikeID');
  const rentalID = body.rentalID == null ? null : positiveId(body.rentalID, 'rentalID');
  if (typeof body.issueType !== 'string' || !body.issueType.trim() ||
      [...body.issueType.trim()].length > 50) {
    throw httpError(400, 'issueType must contain 1 to 50 characters');
  }
  if (body.description != null && typeof body.description !== 'string') {
    throw httpError(400, 'description must be text or null');
  }

  const bike = await pool.query('SELECT bikeid FROM bikes WHERE bikeid = $1', [bikeID]);
  if (!bike.rows[0]) throw httpError(404, 'Bike not found');

  // A rider cannot attach another rider's rental or a rental for another bike.
  if (rentalID !== null) {
    const rental = await pool.query(
      'SELECT rentalid FROM rentals WHERE rentalid = $1 AND riderid = $2 AND bikeid = $3',
      [rentalID, current.id, bikeID]
    );
    if (!rental.rows[0]) throw httpError(400, 'Rental must belong to you and the selected bike');
  }

  try {
    const { rows } = await pool.query(
      `INSERT INTO issues (riderid, bikeid, rentalid, handledbyadminid, issuetype, description, status)
       VALUES ($1, $2, $3, NULL, $4, $5, 'open') RETURNING ${columns}`,
      [current.id, bikeID, rentalID, body.issueType.trim(), body.description == null ? null : body.description.trim()]
    );
    return rows[0];
  } catch (error) {
    if (error.code === '23503') throw httpError(409, 'Related record no longer exists; refresh and try again');
    throw error;
  }
}

async function list(user) {
  const current = actor(user);
  const riderFilter = current.role === 'rider' ? ' WHERE riderid = $1' : '';
  const { rows } = await pool.query(
    `SELECT ${columns} FROM issues${riderFilter} ORDER BY issueid DESC`,
    current.role === 'rider' ? [current.id] : []
  );
  return rows;
}

async function getOne(id, user) {
  const current = actor(user);
  const issueID = positiveId(id, 'Issue ID');
  const values = [issueID];
  let filter = 'issueid = $1';
  if (current.role === 'rider') {
    filter += ' AND riderid = $2';
    values.push(current.id);
  }
  const { rows } = await pool.query(`SELECT ${columns} FROM issues WHERE ${filter}`, values);
  if (!rows[0]) throw httpError(404, 'Issue not found');
  return rows[0];
}

async function updateStatus(id, body, user) {
  const current = actor(user);
  if (current.role !== 'admin') throw httpError(403, 'Only admins can update issue status');
  const issueID = positiveId(id, 'Issue ID');
  bodyObject(body, ['status']);
  if (!statuses.includes(body.status)) {
    throw httpError(400, 'status must be open, in_progress, or resolved');
  }
  // Record the authenticated administrator, never an ID provided in the body.
  try {
    const { rows } = await pool.query(
      `UPDATE issues SET status = $1, handledbyadminid = $2 WHERE issueid = $3 RETURNING ${columns}`,
      [body.status, current.id, issueID]
    );
    if (!rows[0]) throw httpError(404, 'Issue not found');
    return rows[0];
  } catch (error) {
    if (error.code === '23503') throw httpError(409, 'Administrator no longer exists');
    throw error;
  }
}

module.exports = { create, list, getOne, updateStatus };
