const test = require('node:test');
const assert = require('node:assert/strict');

// Run only against a disposable local replica set.
const uri = process.env.TEST_MONGODB_URI;
test('guest ownership, account operations, reports and isolation', {skip: !uri}, async t => {
  assert.match(uri, /^mongodb:\/\/127\.0\.0\.1:\d+\//);
  delete process.env.AURORA_MONGODB_URI;
  process.env.MONGODB_URI = uri;
  process.env.NODE_ENV = 'test';
  process.env.VERCEL = '1';
  process.env.RECAPTCHA_SECRET_KEY = '';
  const app = require('./index');
  const { mongoose } = require('./db');
  const server = app.listen(0, '127.0.0.1');
  t.after(async () => { server.close(); await mongoose.disconnect(); });
  await require('node:events').once(server, 'listening');
  let token;
  async function call(path, body, status = 200) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + path, {
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
      method: body ? 'POST' : 'GET', body: JSON.stringify(body)
    });
    const data = await response.json();
    assert.equal(response.status, status, path + ' ' + data.error);
    return data;
  }
  assert.equal((await call('/health')).ready, true);
  token = (await call('/auth/guest', {role:'employee', recaptchaToken:'local'})).token;
  const employeeId = require('jsonwebtoken').decode(token).guestId;
  assert.equal((await call('/dashboard/stats')).data.totalBalance, 170000);
  const customer = await call('/customers', {Name:'Test', Contact:'1234567', CNIC:'1112223334445'});
  assert.equal((await call('/customers'))[0].CustomerID, customer.id);
  const {AccountNo} = await call('/accounts', {CustomerID:customer.id, Balance:100, Type:'Savings'});
  assert.match(AccountNo, /^AUR/);
  await call('/accounts/deposit', { AccountNo, Amount: -10 }, 400);
  await call('/accounts/deposit', { AccountNo, Amount: 10.25 });
  await call('/accounts/withdraw', { AccountNo, Amount: 20 });
  await call('/transactions/transfer', {FromAccount:AccountNo, ToAccount:AccountNo, Amount:1},400);
  await call('/transactions/transfer', {FromAccount:AccountNo, ToAccount:'G-1001', Amount:50});
  assert.equal((await call('/accounts')).find(a=>a.AccountNo===AccountNo).Balance,40.25);
  assert.equal((await call('/transactions'))[0].Type,'Transfer');
  assert.equal((await call('/dashboard/stats')).data.totalBalance,170090.25);
  token = null;
  token = (await call('/auth/guest', {role:'admin', recaptchaToken:'local'})).token;
  assert.equal((await call('/customers')).length,2);
  assert.equal((await call('/dashboard/stats')).data.totalBalance,170000);
  assert.equal((await call('/transactions')).length,2);
  const guestDb = mongoose.connection.useDb('aurora_bank_guests', {useCache:true});
  await guestDb.models.Account.init();
  assert.ok((await guestDb.collection('accounts').indexes()).some(i => i.expireAfterSeconds === 0));
  assert.equal(await guestDb.collection('accounts').countDocuments({guestId:{$in:[employeeId, require('jsonwebtoken').decode(token).guestId]}, expiresAt:{$type:'date'}}),5);
  for (const path of ['/dashboard/stats','/admin/reports','/admin/system-settings','/employees','/audit-logs']) await call(path);
  token = null;
  const email = Date.now() + '@example.invalid';
  await require('./models/userModel').get().create({ name:'Test', email, username:email, password:'unused' });
  process.env.EMAIL_USER = 'local';
  process.env.EMAIL_PASS = 'local';
  let link;
  t.mock.method(require('./utils/emailService'), 'sendForgotPasswordEmail', async (_, url) => { link = url; });
  await call('/auth/forgot-password', {email, recaptchaToken:'local'});
  const reset = {token:new URL(link).hash.slice(1), password:'local test password', recaptchaToken:'local'};
  await call('/auth/reset-password', reset);
  await call('/auth/reset-password', reset, 400);
  await call('/auth/login', {email, password:reset.password, recaptchaToken:'local'});
  const member = { name:'Practice', email:'demo'+email, password:reset.password, role:'admin', recaptchaToken:'local' };
  await call('/auth/register', member, 201);
  await call('/auth/register', member, 409);
  const signedIn = await call('/auth/login', member);
  assert.equal(signedIn.user.role, 'practice');
  token = signedIn.token;
  await call('/accounts', undefined, 403);
  await call('/employees', undefined, 403);
  assert.equal((await call('/auth/practice')).savings, 5000000);
  await call('/auth/practice', {from:0, cents:5000001}, 400);
  assert.equal((await call('/auth/practice', {from:0, cents:725})).savings, 4999275);
  assert.equal((await call('/auth/practice')).activity.length, 1);
  token = null;
  const second = {...member, email:'second'+email};
  await call('/auth/register', second, 201);
  token = (await call('/auth/login', second)).token;
  assert.equal((await call('/auth/practice')).activity.length, 0);
});
