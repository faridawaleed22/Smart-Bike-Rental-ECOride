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

// All new issues use the same validated, transactional report flow.
async function create(body, user) {
  return require('./reports.service').create(body, user);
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
  return require('./reports.service').updateStatus(id, body, user);
}

module.exports = { create, list, getOne, updateStatus };
