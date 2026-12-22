const { movement, validAmount } = require("./movement");
const Account = require('../models/accountModel');
const Customer = require('../models/customerModel');
const AuditLog = require('../models/auditLogModel');

const AccountController = {
  // Create account
  async createAccount(req, res) {
    try {
      const { CustomerID, Type, Balance } = req.body;
      const CustomerModel = Customer.get();
      if (Balance !== undefined && !validAmount(Balance)) {
        return res.status(400).json({ error: "Invalid opening balance" });
      }

      if (req.user.role === "employee") {
        const customer = await CustomerModel.findOne({ _id: CustomerID, created_by: req.user.id });
        if (!customer) {
          return res.status(403).json({ error: "You can only create accounts for your own customers" });
        }
      }

      const account = await Account.createAccount({ CustomerID, Type, Balance, created_by: req.user.id });

      await AuditLog.logOperation({
        Operation: "INSERT",
        TableAffected: "Account",
        User: req.user.email,
        RecordID: account._id,
        Details: `New ${Type} account created with balance $${Balance}`
      });

      res.json({ success: true, AccountNo: account.accountNo });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  },

  // Get all accounts
  async getAccounts(req, res) {
    try {
      let accounts;
      const AccountModel = Account.get();
      // Ensure Customer model is registered on this connection
      Customer.get();
      
      if (req.user.role === "admin" || req.user.role === "guest") {
        accounts = await AccountModel.find()
          .populate('customerId', 'name cnic')
          .sort({ createdAt: -1 });
      } else {
        accounts = await AccountModel.find({ created_by: req.user.id })
          .populate('customerId', 'name cnic')
          .sort({ createdAt: -1 });
      }

      // Format for frontend
      const formatted = accounts.map(acc => ({
        AccountNo: acc.accountNo,
        Type: acc.type,
        Balance: acc.balance,
        Status: acc.status,
        CustomerID: acc.customerId?._id || 'N/A',
        CustomerName: acc.customerId?.name || 'N/A',
        CNIC: acc.customerId?.cnic || 'N/A',
        CreatedAt: acc.createdAt
      }));

      res.json(formatted);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  },

  // Get accounts for specific customer
  async getAccountsByCustomer(req, res) {
    try {
      const { customerId } = req.params;
      let accounts;
      const AccountModel = Account.get();
      const CustomerModel = Customer.get();

      if (req.user.role === "admin" || req.user.role === "guest") {
        accounts = await AccountModel.find({ customerId });
      } else {
        // Employee: validate customer belongs to them
        const customer = await CustomerModel.findOne({ _id: customerId, created_by: req.user.id });
        if (!customer) return res.status(403).json({ error: "Access denied" });
        accounts = await AccountModel.find({ customerId });
      }

      res.json(accounts.map(a => ({ AccountNo: a.accountNo, Type: a.type, Balance: a.balance })));
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  },

  deposit: movement("Deposit"),
  withdraw: movement("Withdraw"),

  // Delete account
  async deleteAccount(req, res) {
    const { id } = req.params;
    const AccountModel = Account.get();
    try {
      const account = await AccountModel.findOne({ accountNo: id });
      if (!account) throw new Error("Account not found");

      if (req.user.role === "employee" && account.created_by?.toString() !== req.user.id) {
        throw new Error("You can only delete your own accounts");
      }

      await AccountModel.deleteOne({ accountNo: id });

      await AuditLog.logOperation({
        Operation: "DELETE",
        TableAffected: "Account",
        User: req.user.email,
        RecordID: id,
        Details: `Account ${id} deleted`
      });

      res.json({ success: true, message: `Account ${id} deleted` });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  },
};

module.exports = AccountController;
