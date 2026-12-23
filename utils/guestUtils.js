const { randomBytes } = require("node:crypto");
const { asyncLocalStorage } = require("../db");

async function seedGuestData(role) {
  const dummyPassword = randomBytes(32).toString('hex');
  const User = require('../models/userModel').get();
  const Customer = require('../models/customerModel').get();
  const Account = require('../models/accountModel').get();
  const Transaction = require('../models/transactionModel').get();

  // Seed Users
  const adminGuest = await User.create({
    name: 'Admin Guest',
    username: 'admin_guest',
    email: 'admin@guest.com',
    password: dummyPassword,
    role: 'admin'
  });

  const employeeGuest = await User.create({
    name: 'Employee Guest',
    username: 'employee_guest',
    email: 'employee@guest.com',
    password: dummyPassword,
    role: 'employee'
  });

  // Seed Customers
  const c1 = await Customer.create({ created_by: employeeGuest._id, name: 'Alice Smith', cnic: '1234567890123', contact: '03001234567' });
  const c2 = await Customer.create({ created_by: employeeGuest._id, name: 'Bob Johnson', cnic: '9876543210987', contact: '03119876543' });

  // Seed Accounts
  await Account.create([
    { accountNo: 'G-1001', customerId: c1._id, balance: 50000, type: 'Savings', created_by: employeeGuest._id },
    { accountNo: 'G-1002', customerId: c2._id, balance: 120000, type: 'Current', created_by: employeeGuest._id }
  ]);

  // Seed Transactions
  await Transaction.create([
    { toAccount: 'G-1001', created_by: employeeGuest._id, amount: 10000, type: 'Deposit', dateTime: new Date(Date.now() - 86400000) },
    { fromAccount: 'G-1002', toAccount: 'G-1001', created_by: employeeGuest._id, amount: 5000, type: 'Transfer' }
  ]);

  return role === 'admin' 
    ? { id: adminGuest._id, name: adminGuest.name, email: adminGuest.email, role: 'admin' }
    : { id: employeeGuest._id, name: employeeGuest.name, email: employeeGuest.email, role: 'employee' };
}

async function setupGuestSession(role) {
  const guestId = randomBytes(16).toString('hex');
  const expiresAt = new Date(Date.now() + 7200000);
  const guestUser = await asyncLocalStorage.run({ guestId, expiresAt }, () => seedGuestData(role));
  return { guestId, guestUser };
}

module.exports = { setupGuestSession };
