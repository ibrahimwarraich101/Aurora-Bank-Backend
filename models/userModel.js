const mongoose = require('mongoose');
const { getModel } = require('../db');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  username: { type: String, required: true, unique: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  resetDigest: { type: String, select: false },
  resetExpires: { type: Date, select: false },
  practice: {
    type: new mongoose.Schema({
      savings: Number,
      activity: [{ _id: false, from: Number, cents: Number }]
    }, { _id: false }),
    select: false
  },
  phone: { type: String, default: null },
  role: { type: String, enum: ['admin', 'employee', 'guest', 'practice'], default: 'employee' },
  is_active: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now }
});

module.exports = {
  get: () => getModel('User', userSchema),
  userSchema
};
