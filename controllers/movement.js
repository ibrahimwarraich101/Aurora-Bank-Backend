const Account = require('../models/accountModel');
const Transaction = require('../models/transactionModel');
const AuditLog = require('../models/auditLogModel');

function validAmount(value) {
  return Number.isFinite(value) && value >= 0 &&
    Number.isSafeInteger(Math.round(value * 100)) && Math.round(value * 100) / 100 === value;
}

function movement(type) {
  return async (req, res) => {
    const { AccountNo, FromAccount, ToAccount, Amount } = req.body;
    const transfer = type === 'Transfer';
    const primary = transfer ? FromAccount : AccountNo;
    if (typeof primary !== 'string' || !primary || !validAmount(Amount) || !Amount ||
        (transfer && (typeof ToAccount !== 'string' || !ToAccount || primary === ToAccount))) {
      return res.status(400).json({ error: 'Invalid account or amount' });
    }

    const Accounts = Account.get();
    const Transactions = Transaction.get();
    try {
      // Retry write conflicts as a unit. Never publish a debit without its credit and record.
      const result = await Accounts.db.transaction(async session => {
        const filter = { accountNo: primary };
        if (req.user.role === 'employee') filter.created_by = req.user.id;
        const account = await Accounts.findOne(filter).session(session);
        if (!account) return { error: 'Account unavailable' };
        const receiver = transfer && await Accounts.findOne({ accountNo: ToAccount }).session(session);
        if (transfer && !receiver) return { error: 'Receiver account not found' };
        const cents = Math.round(Amount * 100);
        const balance = Math.round(account.balance * 100) + (type === 'Deposit' ? cents : -cents);
        if (balance < 0) return { error: 'Insufficient balance' };
        account.balance = balance / 100;
        if (receiver) receiver.balance = (Math.round(receiver.balance * 100) + cents) / 100;
        if (!validAmount(account.balance) || (receiver && !validAmount(receiver.balance))) {
          return { error: 'Balance exceeds supported range' };
        }
        await account.save({ session });
        if (receiver) await receiver.save({ session });
        const record = new Transactions({
          fromAccount: type === 'Deposit' ? null : primary,
          toAccount: transfer ? ToAccount : type === 'Deposit' ? primary : null,
          amount: Amount, type, created_by: req.user.id
        });
        await record.save({ session });
        return { id: record._id, balance: account.balance };
      });
      if (result.error) return res.status(400).json(result);
      await AuditLog.logOperation({
        Operation: type.toUpperCase(), TableAffected: 'Transaction', User: req.user.email,
        RecordID: result.id, Details: `${type} of Rs. ${Amount} on #${primary}${transfer ? ' to #' + ToAccount : ''}`
      });
      res.json({ success: true, newBalance: result.balance, message: type + ' successful' });
    } catch (error) {
      console.error('Transaction failed', error.name, error.code);
      res.status(500).json({ error: 'Unable to complete transaction' });
    }
  };
}
module.exports = { movement, validAmount };
