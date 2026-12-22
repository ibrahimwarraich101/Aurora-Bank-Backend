const { movement } = require("./movement");
const Transaction = require("../models/transactionModel");

const TransactionController = {
  async getAllTransactions(req, res) {
    try {
      let transactions;
      const TransactionModel = Transaction.get();
      if (req.user.role === "admin" || req.user.role === "guest") {
        transactions = await TransactionModel.find().sort({ dateTime: -1 });
      } else {
        transactions = await TransactionModel.find({ created_by: req.user.id }).sort({ dateTime: -1 });
      }
      res.json(transactions.map(require("../utils/views").transactionView));
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  },

  transfer: movement("Transfer"),
};

module.exports = TransactionController;
