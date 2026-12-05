const pool = require('../config/db');
const v = require('./reportPenalty.validation');
const columns = 'penaltyid, riderid, adminid, accountaction, reason';
const actions = ['warning', 'suspend', 'block', 'reinstate'];

function createService(database) {
  async function create(input, user) {
    const admin = v.actor(user, ['admin']);
    v.body(input, ['riderID', 'accountAction', 'reason']);
    const riderID = v.id(input.riderID, 'riderID');
    if (!actions.includes(input.accountAction)) throw v.error(400, `accountAction must be one of: ${actions.join(', ')}`);
    const reason = v.text(input.reason, 'reason', 2000);
    return v.transaction(database, async client => {
      const { rows } = await client.query('SELECT riderid, account_status FROM riders WHERE riderid=$1 FOR UPDATE', [riderID]);
      if (!rows[0]) throw v.error(404, 'Rider not found');
      const current = rows[0].account_status;
      if (!['active', 'suspended', 'blocked'].includes(current)) throw v.error(409, 'Rider account status requires review');
      if (current === 'blocked' && input.accountAction === 'suspend') {
        throw v.error(409, 'Reinstate a blocked account before changing it to suspended');
      }
      const next = { suspend: 'suspended', block: 'blocked', reinstate: 'active' }[input.accountAction] || current;
      const result = await client.query(
        `INSERT INTO penalties (riderid,adminid,accountaction,reason) VALUES ($1,$2,$3,$4) RETURNING ${columns}`,
        [riderID, admin.id, input.accountAction, reason]
      );
      if (next !== current) await client.query('UPDATE riders SET account_status=$1 WHERE riderid=$2', [next, riderID]);
      return { ...result.rows[0], accountStatus: next };
    });
  }
  async function list(user) {
    const current = v.actor(user, ['rider', 'admin']);
    const filter = current.role === 'rider' ? ' WHERE riderid=$1' : '';
    const { rows } = await database.query(`SELECT ${columns} FROM penalties${filter} ORDER BY penaltyid DESC`, current.role === 'rider' ? [current.id] : []);
    return rows;
  }
  async function getOne(value, user) {
    const current = v.actor(user, ['rider', 'admin']);
    const penaltyID = v.id(value, 'Penalty ID');
    const filter = current.role === 'rider' ? ' AND riderid=$2' : '';
    const { rows } = await database.query(`SELECT ${columns} FROM penalties WHERE penaltyid=$1${filter}`, current.role === 'rider' ? [penaltyID, current.id] : [penaltyID]);
    if (!rows[0]) throw v.error(404, 'Penalty not found');
    return rows[0];
  }
  // Integration contract: call INSIDE the new-rental transaction and pass its client.
  // The lock serializes starting a rental with an admin imposing a restriction.
  async function assertCanStartRental(value, client) {
    const riderID = v.id(value, 'riderID');
    if (!client || typeof client.query !== 'function') throw v.error(500, 'Rental transaction client is required');
    const { rows } = await client.query('SELECT riderid, account_status FROM riders WHERE riderid=$1 FOR UPDATE', [riderID]);
    if (!rows[0]) throw v.error(404, 'Rider not found');
    if (rows[0].account_status !== 'active') throw v.error(403, 'This account cannot start new rentals');
  }
  return { create, list, getOne, assertCanStartRental };
}
module.exports = { ...createService(pool), createService };
