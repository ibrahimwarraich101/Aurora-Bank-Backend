const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_ENV = 'production';
process.env.VERCEL = '1';
delete process.env.MONGODB_URI;
const app = require('./index');
const { mongoose } = require('./db');

test('cold start, unavailable database and retry', async t => {
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await require('node:events').once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const connect = t.mock.method(mongoose, 'connect', async () => { throw Error('offline'); });
  assert.equal((await fetch(base)).status, 200);
  assert.equal(connect.mock.callCount(), 0);
  process.env.MONGODB_URI = 'mongodb://localhost/test';
  process.env.JWT_SECRET = 'test-only';
  assert.equal((await fetch(base + '/accounts')).status, 503);
  connect.mock.mockImplementation(async () => mongoose);
  assert.equal((await fetch(base + '/accounts')).status, 401);
  assert.equal(connect.mock.callCount(), 2);
});
