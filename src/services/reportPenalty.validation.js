function error(status, message) {
  return Object.assign(new Error(message), { status });
}
function id(value, name) {
  if (!['number', 'string'].includes(typeof value) || !/^[1-9][0-9]*$/.test(String(value))) {
    throw error(400, `${name} must be a positive integer`);
  }
  const result = Number(value);
  if (!Number.isSafeInteger(result) || result > 2147483647) throw error(400, `${name} is out of range`);
  return result;
}
function actor(user, roles) {
  if (!user || !roles.includes(user.role)) throw error(403, 'Forbidden: insufficient role');
  return { id: id(user.id, 'User ID'), role: user.role };
}
function body(value, allowed) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw error(400, 'A JSON object is required');
  if (Object.keys(value).some(key => !allowed.includes(key))) throw error(400, 'Unsupported request fields');
}
function text(value, name, max) {
  if (typeof value !== 'string' || !value.trim() || [...value.trim()].length > max) {
    throw error(400, `${name} must contain 1 to ${max} characters`);
  }
  return value.trim();
}
async function transaction(pool, work) {
  const client = await pool.connect();
  let started = false;
  try {
    await client.query('BEGIN');
    started = true;
    const result = await work(client);
    await client.query('COMMIT');
    started = false;
    return result;
  } catch (failure) {
    if (started) {
      try { await client.query('ROLLBACK'); }
      catch (rollbackError) { failure.rollbackError = rollbackError; }
    }
    if (failure.code === '23503') throw error(409, 'A related record no longer exists');
    throw failure;
  } finally { client.release(); }
}
module.exports = { error, id, actor, body, text, transaction };
