// Reports owns this adapter; all bike status writes stay in Khalid's service.
function createHooks(getBikeService = () => require('./bikes.service')) {
  async function synchronize(client, { report }) {
    // The caller holds the bike row lock and owns the transaction.
    const safety = await client.query(
      `SELECT EXISTS (SELECT 1 FROM issues WHERE bikeid=$1
       AND (LOWER(TRIM(issuetype)) LIKE '%damage%' OR LOWER(TRIM(issuetype)) LIKE '%maintenance%')
       AND status IN ('open','in_progress')) AS unsafe`, [report.bikeid]
    );
    // Resolution never restores availability automatically.
    if (!safety.rows[0].unsafe) return;

    const rental = await client.query(
      `SELECT EXISTS (SELECT 1 FROM rentals WHERE bikeid=$1
       AND status='active' AND endtime IS NULL) AS active`, [report.bikeid]
    );
    const bike = await client.query('SELECT status FROM bikes WHERE bikeid=$1', [report.bikeid]);
    if (!bike.rows[0]) throw Object.assign(new Error('Bike not found'), { status: 404 });
    // Do not weaken an existing out-of-service restriction.
    const next = rental.rows[0].active ? 'rented'
      : bike.rows[0].status === 'out_of_service' ? 'out_of_service' : 'maintenance';
    let service;
    try { service = getBikeService(); }
    catch (cause) {
      if (cause.code !== 'MODULE_NOT_FOUND') throw cause;
      throw Object.assign(new Error('Khalid bike-service dependency is not installed'), { status: 503, cause });
    }
    if (typeof service.updateBikeStatus !== 'function') {
      throw Object.assign(new Error('Bike-status integration requires Khalid clean commit 16799ff or a compatible later version'), { status: 503 });
    }
    await service.updateBikeStatus(report.bikeid, next, client);
  }
  return { onReport: synchronize, onReview: synchronize };
}
module.exports = { createHooks };
