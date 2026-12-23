const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_ENV = 'production';
process.env.VERCEL = '1';
delete process.env.MONGODB_URI;
delete process.env.AURORA_MONGODB_URI;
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

test('Atlas fallback preserves encoded credentials, database and TLS within the same cluster domain', () => {
  const { atlasFallback } = require('./utils/atlas');
  const uri = 'mongodb+srv://test:p%40ss@cluster.example.mongodb.net/bank?retryWrites=true';
  const seeds = 'mongodb://a.example.mongodb.net:27017,b.example.mongodb.net:27017/?ssl=true&authSource=admin&replicaSet=rs';
  assert.equal(atlasFallback(uri, seeds), seeds.replace('://', '://test:p%40ss@').replace('/?', '/bank?') + '&retryWrites=true');
  assert.equal(atlasFallback(uri, seeds.replace('a.example', 'a.other')), null);
  assert.equal(atlasFallback(uri, seeds.replace('ssl=true', 'ssl=false')), null);
  assert.equal(atlasFallback(uri, undefined), null);
});
