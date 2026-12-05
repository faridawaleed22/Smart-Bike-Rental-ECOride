const pool = require('../config/db');
const v = require('./reportPenalty.validation');
const types = ['Damage', 'Maintenance', 'Payment', 'Technical'];
const safetyTypes = ['Damage', 'Maintenance'];
const columns = 'issueid, riderid, bikeid, rentalid, handledbyadminid, issuetype, description, status';
const states = ['open', 'in_progress', 'resolved'];

function createService(database) {
  let integration;
  // Called by application composition only, never by request data.
  // Khalid supplies both callbacks; they must use this transaction's client.
  function configureBikeStatus(handlers) {
    if (!handlers || typeof handlers.onReport !== 'function' || typeof handlers.onReview !== 'function') {
      throw new Error('onReport and onReview bike-status callbacks are required');
    }
    integration = { onReport: handlers.onReport, onReview: handlers.onReview };
  }
  function requireIntegration() {
    if (!integration) throw v.error(503, 'Bike-status integration has not been configured');
    return integration;
  }
  async function create(input, user) {
    const rider = v.actor(user, ['rider']);
    v.body(input, ['bikeID', 'rentalID', 'issueType', 'description']);
    const bikeID = v.id(input.bikeID, 'bikeID');
    const rentalID = v.id(input.rentalID, 'rentalID');
    if (!types.includes(input.issueType)) throw v.error(400, `issueType must be one of: ${types.join(', ')}`);
    const description = v.text(input.description, 'description', 4000);
    const handlers = safetyTypes.includes(input.issueType) ? requireIntegration() : null;
    return v.transaction(database, async client => {
      const bike = await client.query('SELECT bikeid, status FROM bikes WHERE bikeid=$1 FOR UPDATE', [bikeID]);
      if (!bike.rows[0]) throw v.error(404, 'Bike not found');
      const rental = await client.query(
        "SELECT rentalid FROM rentals WHERE rentalid=$1 AND riderid=$2 AND bikeid=$3 AND status IN ('active','completed')",
        [rentalID, rider.id, bikeID]
      );
      if (!rental.rows[0]) throw v.error(400, 'Rental must belong to you and this bike, and be active or completed');
      const { rows } = await client.query(
        `INSERT INTO issues (riderid,bikeid,rentalid,handledbyadminid,issuetype,description,status)
         VALUES ($1,$2,$3,NULL,$4,$5,'open') RETURNING ${columns}`,
        [rider.id, bikeID, rentalID, input.issueType, description]
      );
      if (handlers) {
        await handlers.onReport(client, { report: rows[0], actor: rider });
        const after = await client.query('SELECT status FROM bikes WHERE bikeid=$1', [bikeID]);
        if (!after.rows[0] || !['rented', 'maintenance', 'out_of_service'].includes(after.rows[0].status)) {
          throw v.error(409, 'Bike-status handler did not make the unsafe bike unavailable');
        }
      }
      return rows[0];
    });
  }
  async function list(user) {
    const current = v.actor(user, ['rider', 'admin']);
    const filter = current.role === 'rider' ? ' AND riderid=$2' : '';
    const { rows } = await database.query(`SELECT ${columns} FROM issues WHERE issuetype=ANY($1::text[])${filter} ORDER BY issueid DESC`, current.role === 'rider' ? [types, current.id] : [types]);
    return rows;
  }
  async function getOne(value, user) {
    const current = v.actor(user, ['rider', 'admin']);
    const issueID = v.id(value, 'Report ID');
    const filter = current.role === 'rider' ? ' AND riderid=$3' : '';
    const { rows } = await database.query(`SELECT ${columns} FROM issues WHERE issueid=$1 AND issuetype=ANY($2::text[])${filter}`, current.role === 'rider' ? [issueID, types, current.id] : [issueID, types]);
    if (!rows[0]) throw v.error(404, 'Report not found');
    return rows[0];
  }
  async function updateStatus(value, input, user) {
    const admin = v.actor(user, ['admin']);
    const issueID = v.id(value, 'Report ID');
    v.body(input, ['status']);
    if (!states.includes(input.status)) throw v.error(400, 'Invalid report status');
    return v.transaction(database, async client => {
      const lookup = await client.query('SELECT bikeid FROM issues WHERE issueid=$1 AND issuetype=ANY($2::text[])', [issueID, types]);
      if (!lookup.rows[0]) throw v.error(404, 'Report not found');
      const bikeID = lookup.rows[0].bikeid;
      // Always lock bike before issue: consistent with report creation.
      const bike = await client.query('SELECT bikeid FROM bikes WHERE bikeid=$1 FOR UPDATE', [bikeID]);
      if (!bike.rows[0]) throw v.error(404, 'Bike not found');
      const original = await client.query(`SELECT ${columns} FROM issues WHERE issueid=$1 AND bikeid=$2 FOR UPDATE`, [issueID, bikeID]);
      if (!original.rows[0] || !types.includes(original.rows[0].issuetype)) throw v.error(409, 'Report changed; reload it');
      const handlers = safetyTypes.includes(original.rows[0].issuetype) ? requireIntegration() : null;
      const { rows } = await client.query(`UPDATE issues SET status=$1,handledbyadminid=$2 WHERE issueid=$3 RETURNING ${columns}`, [input.status, admin.id, issueID]);
      if (handlers) await handlers.onReview(client, { report: rows[0], previousStatus: original.rows[0].status, actor: admin });
      return rows[0];
    });
  }
  async function getAdminStats(user) {
    v.actor(user, ['admin']);
    const { rows } = await database.query(`SELECT
      (SELECT COUNT(*)::int FROM bikes) AS total_bikes,
      (SELECT COUNT(*)::int FROM bikes WHERE status='available') AS available_bikes,
      (SELECT COUNT(*)::int FROM rentals WHERE status='active') AS active_rentals,
      (SELECT COUNT(*)::int FROM issues WHERE status='open') AS open_issues`);
    return rows[0];
  }
  return { create, list, getOne, updateStatus, configureBikeStatus, getAdminStats };
}
const service = createService(pool);
service.configureBikeStatus(require('./reportsBike.integration').createHooks());
module.exports = { ...service, createService, isDamageReportType: value => safetyTypes.includes(value) };
