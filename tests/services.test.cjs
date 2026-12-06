const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const v = require('../src/services/reportPenalty.validation');
function load(name) {
  const module = { exports: {} };
  const file = path.join(__dirname, '../src/services', name + '.service.js');
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), {
    module, require: name => name === '../config/db' ? {} : name === './reportsBike.integration' ? require('../src/services/reportsBike.integration') : v
  }, { filename: file });
  return module.exports.createService;
}
const penalties = load('penalties');
const reports = load('reports');
const admin = { id: 7, role: 'admin' };
const rider = { id: 1, role: 'rider' };
const input = { bikeID: 2, rentalID: 3, issueType: 'Damage', description: 'Brake failure' };
function database({ status = 'active', bike = 'available', rental = true, failUpdate = false } = {}) {
  let state = { status, bike, penalties: [], issues: [] };
  let snapshot;
  let released = false;
  async function query(sql, values = []) {
    if (sql === 'BEGIN') snapshot = structuredClone(state);
    else if (sql === 'ROLLBACK') state = snapshot;
    else if (sql === 'COMMIT') snapshot = undefined;
    else if (sql.startsWith('SELECT riderid')) return { rows: [{ riderid: 1, account_status: state.status }] };
    else if (sql.startsWith('INSERT INTO penalties')) {
      const row = { penaltyid: 1, riderid: values[0], adminid: values[1], accountaction: values[2], reason: values[3] };
      state.penalties.push(row); return { rows: [row] };
    } else if (sql.startsWith('UPDATE riders')) {
      if (failUpdate) throw new Error('simulated database failure');
      state.status = values[0];
    } else if (sql.startsWith('SELECT bikeid, status')) return { rows: [{ bikeid: 2, status: state.bike }] };
    else if (sql.startsWith('SELECT rentalid')) return { rows: rental ? [{ rentalid: 3 }] : [] };
    else if (sql.startsWith('INSERT INTO issues')) {
      const row = { issueid: 1, riderid: values[0], bikeid: values[1], rentalid: values[2], status: 'open' };
      state.issues.push(row); return { rows: [row] };
    } else if (sql.startsWith('SELECT status FROM bikes')) return { rows: [{ status: state.bike }] };
    else throw new Error('Unexpected test query: ' + sql);
    return { rows: [] };
  }
  const client = { query, release() { released = true; } };
  return { query, connect: async () => client, client, state: () => state, setBike: value => { state.bike = value; }, released: () => released };
}
const penaltyInput = { riderID: 1, accountAction: 'suspend', reason: 'Reviewed case' };
test('rider cannot assign a penalty', async () => {
  await assert.rejects(penalties(database()).create(penaltyInput, rider), { status: 403 });
});
test('caller cannot spoof the administrator', async () => {
  await assert.rejects(penalties(database()).create({ ...penaltyInput, adminID: 9 }, admin), { status: 400 });
});
test('suspension records authenticated admin and blocks new rental guard', async () => {
  const db = database(); const service = penalties(db);
  const result = await service.create(penaltyInput, admin);
  assert.equal(result.adminid, 7); assert.equal(db.state().status, 'suspended');
  await assert.rejects(service.assertCanStartRental(1, db.client), { status: 403 });
  assert.equal(db.released(), true);
});
test('failed account update rolls back the penalty', async () => {
  const db = database({ failUpdate: true });
  await assert.rejects(penalties(db).create(penaltyInput, admin), /simulated/);
  assert.equal(db.state().penalties.length, 0); assert.equal(db.state().status, 'active');
  assert.equal(db.released(), true);
});
test('warning does not lift an existing block', async () => {
  const db = database({ status: 'blocked' });
  await penalties(db).create({ ...penaltyInput, accountAction: 'warning' }, admin);
  assert.equal(db.state().status, 'blocked');
});
test('explicit reinstatement allows rental guard', async () => {
  const db = database({ status: 'suspended' }); const service = penalties(db);
  await service.create({ ...penaltyInput, accountAction: 'reinstate' }, admin);
  await service.assertCanStartRental(1, db.client);
  assert.equal(db.state().status, 'active');
});
test('reports fail closed until bike integration is configured', async () => {
  await assert.rejects(reports(database()).create(input, rider), { status: 503 });
});
test('reports reject administrator creation and caller-supplied ownership', async () => {
  const service = reports(database());
  await assert.rejects(service.create(input, admin), { status: 403 });
  await assert.rejects(service.create({ ...input, riderID: 9 }, rider), { status: 400 });
});
test('unowned or mismatched rental cannot produce a report', async () => {
  const db = database({ rental: false }); const service = reports(db);
  service.configureBikeStatus({ onReport: async () => {}, onReview: async () => {} });
  await assert.rejects(service.create(input, rider), { status: 400 });
  assert.equal(db.state().issues.length, 0);
});
test('report and bike changes share one transaction; no penalty is imposed', async () => {
  const db = database(); const service = reports(db);
  service.configureBikeStatus({ onReport: async client => {
    assert.equal(client, db.client); db.setBike('maintenance');
  }, onReview: async () => {} });
  await service.create(input, rider);
  assert.equal(db.state().issues.length, 1); assert.equal(db.state().bike, 'maintenance');
  assert.equal(db.state().penalties.length, 0); assert.equal(db.state().status, 'active');
});
test('failing integration rolls back report and bike changes', async () => {
  const db = database(); const service = reports(db);
  service.configureBikeStatus({ onReport: async () => {
    db.setBike('maintenance'); throw new Error('integration failed');
  }, onReview: async () => {} });
  await assert.rejects(service.create(input, rider), /integration failed/);
  assert.equal(db.state().issues.length, 0); assert.equal(db.state().bike, 'available');
});
test('handler leaving unsafe bike available causes rollback', async () => {
  const db = database(); const service = reports(db);
  service.configureBikeStatus({ onReport: async () => {}, onReview: async () => {} });
  await assert.rejects(service.create(input, rider), { status: 409 });
  assert.equal(db.state().issues.length, 0);
});
for (const issueType of ['Payment', 'Technical']) {
  test(`${issueType} creates a report without changing bike or account state`, async () => {
    const db = database(); const service = reports(db);
    service.configureBikeStatus({ onReport: async () => { throw new Error('Safety hook must not run'); }, onReview: async () => {} });
    await service.create({ ...input, issueType }, rider);
    assert.equal(db.state().issues.length, 1);
    assert.equal(db.state().bike, 'available');
    assert.equal(db.state().status, 'active');
  });
}
test('Maintenance requires bike integration', async () => {
  await assert.rejects(reports(database()).create({ ...input, issueType: 'Maintenance' }, rider), { status: 503 });
});
test('old free-text issue classification is rejected', async () => {
  await assert.rejects(reports(database()).create({ ...input, issueType: 'Damaged Bike' }, rider), { status: 400 });
});
test('admin stats reject riders and preserve existing counters', async () => {
  const counts = { total_bikes: 5, available_bikes: 2, active_rentals: 1, open_issues: 3 };
  let calls = 0;
  const service = reports({ query: async () => { calls++; return { rows: [counts] }; } });
  await assert.rejects(service.getAdminStats(rider), { status: 403 });
  assert.equal(calls, 0);
  assert.equal(await service.getAdminStats(admin), counts);
});
for (const issueType of ['Damage', 'Maintenance', 'Payment', 'Technical']) {
  test(`${issueType} resolution records admin; only safety types invoke bike integration`, async () => {
    let row = { issueid: 1, bikeid: 2, issuetype: issueType, status: 'open', handledbyadminid: null };
    let backup; let calls = 0;
    const client = { release() {}, async query(sql, values = []) {
      if (sql === 'BEGIN') backup = { ...row };
      else if (sql === 'ROLLBACK') row = backup;
      else if (sql === 'COMMIT') return { rows: [] };
      else if (sql.startsWith('SELECT bikeid')) return { rows: [{ bikeid: 2 }] };
      else if (sql.startsWith('SELECT issueid')) return { rows: [{ ...row }] };
      else if (sql.startsWith('UPDATE issues')) { row.status = values[0]; row.handledbyadminid = values[1]; return { rows: [{ ...row }] }; }
      else throw new Error('Unexpected query: ' + sql);
      return { rows: [] };
    } };
    const service = reports({ connect: async () => client });
    service.configureBikeStatus({ onReport: async () => {}, onReview: async (passed, context) => {
      assert.equal(passed, client); assert.equal(context.previousStatus, 'open');
      assert.equal(context.report.status, 'resolved'); calls++;
    } });
    await assert.rejects(service.updateStatus(1, { status: 'resolved' }, rider), { status: 403 });
    await assert.rejects(service.updateStatus(1, { status: 'closed' }, admin), { status: 400 });
    const result = await service.updateStatus(1, { status: 'resolved' }, admin);
    assert.equal(result.handledbyadminid, 7);
    assert.equal(calls, ['Damage', 'Maintenance'].includes(issueType) ? 1 : 0);
  });
}
const { createHooks } = require('../src/services/reportsBike.integration');
for (const [label, unsafe, active, current, expected] of [
  ['idle unsafe bike', true, false, 'available', 'maintenance'],
  ['unsafe active rental remains returnable', true, true, 'rented', 'rented'],
  ['existing out-of-service restriction retained', true, false, 'out_of_service', 'out_of_service'],
  ['last safety issue resolved does not auto-restore', false, false, 'maintenance', null],
  ['another unresolved issue prevents restoration', true, false, 'maintenance', 'maintenance']
]) {
  test(label, async () => {
    const calls = [];
    const client = { async query(sql) {
      if (sql.includes(' AS unsafe')) return { rows: [{ unsafe }] };
      if (sql.includes(' AS active')) return { rows: [{ active }] };
      if (sql.startsWith('SELECT status')) return { rows: [{ status: current }] };
      throw new Error('Unexpected query: ' + sql);
    } };
    const hooks = createHooks(() => ({ async updateBikeStatus(...args) { calls.push(args); } }));
    await hooks.onReview(client, { report: { bikeid: 2, status: 'resolved' } });
    assert.equal(calls.length, expected === null ? 0 : 1);
    if (expected !== null) {
      assert.equal(calls[0][0], 2); assert.equal(calls[0][1], expected); assert.equal(calls[0][2], client);
    }
  });
}
test('adapter propagates bike-service failure to report transaction', async () => {
  const client = { async query(sql) {
    return { rows: [sql.includes(' AS unsafe') ? { unsafe: true } : sql.includes(' AS active') ? { active: false } : { status: 'available' }] };
  } };
  const hooks = createHooks(() => ({ async updateBikeStatus() { throw new Error('bike update failed'); } }));
  await assert.rejects(hooks.onReport(client, { report: { bikeid: 2 } }), /bike update failed/);
});
