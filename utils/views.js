// The browser uses the original API's field names, while MongoDB uses camelCase.
const customerView = c => ({
  CustomerID: c._id, Name: c.name, CNIC: c.cnic, Contact: c.contact, CreatedAt: c.createdAt
});
const transactionView = t => ({
  TransID: t._id, FromAccount: t.fromAccount, ToAccount: t.toAccount,
  Amount: t.amount, Type: t.type, DateTime: t.dateTime
});
const logView = log => ({
  LogID: log._id, Operation: log.operation, TableAffected: log.tableAffected,
  User: log.user, DateTime: log.dateTime, details: log.details,
  action: log.operation, performed_by_name: log.user
});
module.exports = { customerView, transactionView, logView };
