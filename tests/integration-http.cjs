// Real PostgreSQL + HTTP test. Creates and removes ONLY a fresh, random test schema.
// Reads connection credentials from the existing config; never prints them.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Pool } = require('pg');
const jwt = require('jsonwebtoken');
const original = require('../src/config/db');
const schema = 'ecoride_test_' + crypto.randomBytes(8).toString('hex');
const database = new Pool({ ...original.options, password: original.options.password, max: 8,
  options: `-c search_path=${schema} -c statement_timeout=15000 -c lock_timeout=10000` });
let created = false, server, passed = 0;
const originalError = console.error;
const diagnosticErrors = [];
function pass(message) { passed++; console.log('PASS:', message); }
async function main() {
  await original.query(`CREATE SCHEMA "${schema}"`);
  created = true;
  await database.query(fs.readFileSync(path.join(__dirname, '../schema/01_create_tables.sql'), 'utf8'));
  const migration = fs.readFileSync(path.join(__dirname, '../schema/04_rider_account_status.sql'), 'utf8')
    .replace(/^\uFEFF/, '').replace(/public\.riders/g, `"${schema}".riders`);
  await database.query(migration);
  pass('Actual schema and account-status migration execute in isolated PostgreSQL schema');
  await database.query(`
    INSERT INTO riders (fullname,email,password,phonenumber) VALUES
      ('Test Rider','rider@test.invalid','unused','01000000001'),
      ('Other Rider','other@test.invalid','unused','01000000002');
    INSERT INTO admins (fullname,email,password) VALUES ('Test Admin','admin@test.invalid','unused');
    INSERT INTO companies(companyname,companyemail) VALUES ('Test Company','company@test.invalid');
    INSERT INTO pricing_plans(plantype,price) VALUES ('hourly',60);
    INSERT INTO stations(stationname,location,dockcapacity) VALUES ('Test Station','Isolated schema',4);
    INSERT INTO bikes(companyid,qrcode,status,lock_state) VALUES
      (1,'TEST-ONE','available','LOCKED'),(1,'TEST-TWO','available','LOCKED');
    INSERT INTO docks(stationid,bikeid,status) VALUES
      (1,1,'occupied'),(1,2,'occupied'),(1,NULL,'available'),(1,NULL,'available');
  `);
  await assert.rejects(database.query("UPDATE riders SET account_status='invalid' WHERE riderid=1"), { code: '23514' });
  pass('Database rejects invalid account status');
  // All production modules imported below receive the isolated pool.
  require.cache[require.resolve('../src/config/db')].exports = database;
  process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
  process.env.DEVICE_KEY = 'ecoride-integration-device-key';
  const token = (id, role) => jwt.sign({ sub:id, role }, process.env.JWT_SECRET, { expiresIn:'10m' });
  const rider = token(1,'rider'), other = token(2,'rider'), admin = token(1,'admin');
  // Expected HTTP rejections are asserted below; keep terminal output readable.
  console.error = (...args) => diagnosticErrors.push(args.map(x => x?.message || String(x)).join(' '));
  const app = require('../src/app');
  server = await new Promise((resolve, reject) => {
    const instance = app.listen(0,'127.0.0.1',()=>resolve(instance)); instance.on('error',reject);
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  async function request(method, url, auth, body, expected) {
    const response = await fetch(base+url,{method, headers:{'Content-Type':'application/json',...(auth?{Authorization:`Bearer ${auth}`}:{})},...(body?{body:JSON.stringify(body)}:{}), signal:AbortSignal.timeout(20000)});
    const result = await response.json();
    assert.equal(response.status,expected,`${method} ${url}: ${JSON.stringify(result)}`);
    return result;
  }
  const bikeStatus = async id => (await database.query('SELECT status,lock_state FROM bikes WHERE bikeid=$1',[id])).rows[0];
  const start = (id, auth=rider, expected=201) => request('POST',`/bikes/${id}/unlock`,auth,{qr_payload:id===1?'TEST-ONE':'TEST-TWO',pricing_id:1},expected);
  const end = (id, auth=rider, expected=200) => request('POST',`/rentals/${id}/end`,auth,{endStationID:1},expected);
  const review = (id,status='resolved')=>request('PATCH',`/reports/${id}/status`,admin,{status},200);
  const restrict = action=>request('POST','/penalties',admin,{riderID:1,accountAction:action,reason:'Integration test admin review'},201);
  for(const endpoint of ['/reports','/penalties','/issues','/admin/stats']) await request('GET',endpoint,null,null,401);
  await request('GET','/admin/stats',rider,null,403);
  await request('GET','/admin/stats',admin,null,200);
  await request('POST','/penalties',rider,{riderID:2,accountAction:'block',reason:'not allowed'},403);
  await request('POST','/reports',admin,{bikeID:1,rentalID:1,issueType:'Damage',description:'test'},403);
  const noDeviceKey = await fetch(base+'/bikes/1/lock-status');
  assert.equal(noDeviceKey.status,401);
  const withDeviceKey = await fetch(base+'/bikes/1/lock-status',{headers:{'x-device-key':process.env.DEVICE_KEY}});
  assert.equal(withDeviceKey.status,200);
  const locationWrite = await fetch(base+'/bikes/1/location',{method:'POST',headers:{'Content-Type':'application/json','x-device-key':process.env.DEVICE_KEY},body:JSON.stringify({lat:30.0262,lng:31.7195})});
  assert.equal(locationWrite.status,200);
  await request('GET','/bikes/1/location',rider,null,200);
  const badLocation = await fetch(base+'/bikes/1/location',{method:'POST',headers:{'Content-Type':'application/json','x-device-key':process.env.DEVICE_KEY},body:JSON.stringify({lat:120,lng:31})});
  assert.equal(badLocation.status,400);
  pass('Admin stats and device-authenticated lock/GPS endpoints work with correct access controls');
  const rental = (await start(1)).rental;
  await request('POST','/reports',rider,{bikeID:2,rentalID:rental.rentalid,issueType:'Damage',description:'wrong bike'},400);
  const payload={bikeID:1,rentalID:rental.rentalid,issueType:'Damage',description:'Unsafe brakes'};
  const damage=(await request('POST','/reports',rider,payload,201)).data;
  const maintenance=(await request('POST','/issues',rider,{...payload,issueType:'Maintenance'},201)).data;
  assert.equal((await bikeStatus(1)).status,'rented');
  assert.equal((await bikeStatus(1)).lock_state,'UNLOCKED');
  assert.equal((await database.query('SELECT account_status FROM riders WHERE riderid=1')).rows[0].account_status,'active');
  await request('GET',`/reports/${damage.issueid}`,other,null,404);
  await request('PATCH',`/reports/${damage.issueid}/status`,rider,{status:'resolved'},403);
  await request('PATCH','/bikes/1/status',admin,{status:'available'},409);
  pass('Reports preserve active ride; ownership enforced; reporting alone does not penalize rider');
  await restrict('suspend');
  await start(2,rider,403);
  await end(rental.rentalid,other,404);
  await end(rental.rentalid);
  assert.equal((await bikeStatus(1)).status,'maintenance');
  assert.equal((await bikeStatus(1)).lock_state,'LOCKED');
  await start(1,other,409);
  pass('Suspended rider cannot start but can return; unsafe return stays locked and unavailable');
  await review(damage.issueid);
  await request('PATCH','/bikes/1/status',admin,{status:'available'},409);
  const resolved=await request('PATCH',`/issues/${maintenance.issueid}/status`,admin,{status:'resolved'},200);
  assert.equal(resolved.data.handledbyadminid,1);
  assert.equal((await bikeStatus(1)).status,'maintenance');
  await request('PATCH','/bikes/1/status',admin,{status:'available'},200);
  pass('All safety reports must resolve; admin explicitly restores availability');
  await restrict('block'); await start(2,rider,403);
  await restrict('warning'); await start(2,rider,403);
  await restrict('reinstate');
  const rental2=(await start(2)).rental; await end(rental2.rentalid);
  pass('Block survives warning; reinstatement permits rental with same existing JWT');
  // A committed completed rental permits reporting damage after return.
  const after=(await request('POST','/reports',rider,payload,201)).data;
  assert.equal((await bikeStatus(1)).status,'maintenance');
  await database.query("UPDATE bikes SET status='available' WHERE bikeid=1");
  await start(1,other,409);
  await request('PATCH','/bikes/1/status',admin,{status:'maintenance'},200);
  pass('Rental start independently rejects unresolved safety issues even if bike status is stale');
  await review(after.issueid); await request('PATCH','/bikes/1/status',admin,{status:'available'},200);
  pass('Post-rental damage immediately makes bike unavailable');
  const service=require('../src/services/reports.service');
  const before=Number((await database.query('SELECT COUNT(*) AS n FROM issues')).rows[0].n);
  service.configureBikeStatus({onReport:async()=>{throw new Error('Intentional integration rollback test');},onReview:async()=>{}});
  try {await request('POST','/reports',rider,payload,500);}
  finally {service.configureBikeStatus(require('../src/services/reportsBike.integration').createHooks());}
  assert.equal(Number((await database.query('SELECT COUNT(*) AS n FROM issues')).rows[0].n),before);
  assert.equal((await bikeStatus(1)).status,'available');
  pass('Failed bike integration rolls back the inserted report');
  const penaltyCount=Number((await database.query('SELECT COUNT(*) AS n FROM penalties')).rows[0].n);
  await request('POST','/penalties',token(999999,'admin'),{riderID:1,accountAction:'block',reason:'missing admin'},409);
  assert.equal(Number((await database.query('SELECT COUNT(*) AS n FROM penalties')).rows[0].n),penaltyCount);
  assert.equal((await database.query('SELECT account_status FROM riders WHERE riderid=1')).rows[0].account_status,'active');
  pass('Invalid administrator leaves penalty count and account status unchanged');
  // Two different bike locks must still serialize on the rider account lock.
  const attempts=await Promise.all([1,2].map(async id=>{
    const response=await fetch(base+`/bikes/${id}/unlock`,{method:'POST',headers:{Authorization:`Bearer ${rider}`,'Content-Type':'application/json'},body:JSON.stringify({qr_payload:id===1?'TEST-ONE':'TEST-TWO',pricing_id:1}),signal:AbortSignal.timeout(20000)});
    return {status:response.status,body:await response.json()};
  }));
  assert.deepEqual(attempts.map(x=>x.status).sort(),[201,409]);
  await end(attempts.find(x=>x.status===201).body.rental.rentalid);
  pass('Concurrent starts for the same rider produce only one active rental');
  console.log(`ALL ${passed} PostgreSQL/HTTP checks passed.`);
}
main().catch(error=>{originalError('INTEGRATION TEST FAILED:',error.message); originalError(diagnosticErrors.join('\n'));process.exitCode=1;}).finally(async()=>{
  console.error = originalError;
  if(server) await new Promise(resolve=>server.close(resolve));
  await database.end();
  if(created) {
    try {await original.query(`DROP SCHEMA "${schema}" CASCADE`);console.log('CLEANUP: temporary test schema removed; public records unchanged.');}
    catch(error){console.error('Cleanup failed for '+schema+': '+error.message);process.exitCode=1;}
  }
  await original.end();
});
