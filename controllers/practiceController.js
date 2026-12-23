const { randomUUID } = require('node:crypto');
const bcrypt = require('bcryptjs');
const User = require('../models/userModel');

// Public registration never grants access to the staff portal.
async function register(req, res) {
  const { name, email, password } = req.body;
  if (typeof name !== 'string' || !name.trim() || name.length > 80 ||
      typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password) > 72) {
    return res.status(400).json({ error: 'Enter your name, email and a password of at least 12 characters (72 bytes maximum).' });
  }
  try {
    await User.get().create({
      name: name.trim(), email: email.trim().toLowerCase(), role: 'practice',
      username: 'practice_' + randomUUID(), password: await bcrypt.hash(password, 12),
      practice: { savings: 5000000, activity: [] }
    });
    res.status(201).json({ success: true });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ error: 'Email already registered. Sign in or reset your password.' });
    res.status(503).json({ error: 'Registration unavailable. Please try again later.' });
  }
}

async function practice(req, res) {
  const filter = { _id: req.user.id, role: 'practice', is_active: true };
  const users = User.get();
  const projection = '+practice';
  try {
    if (req.method === 'GET') {
      const user = await users.findOne(filter).select(projection);
      if (!user) return res.sendStatus(401);
      return res.json(user.practice);
    }
    // Two fictional accounts share a fixed total, in paisa. Check and move funds atomically.
    const { from, cents } = req.body;
    if (![0, 1].includes(from) || !Number.isSafeInteger(cents) || cents <= 0 || cents > 17000000) {
      return res.status(400).json({error:'Invalid transfer.'});
    }
    filter['practice.savings'] = from === 0 ? { $gte: cents } : { $lte: 17000000 - cents };
    const user = await users.findOneAndUpdate(filter, {
      $inc: { 'practice.savings': from === 0 ? -cents : cents },
      $push: { 'practice.activity': { $each: [{ from, cents }], $position: 0, $slice: 50 } }
    }, { returnDocument: 'after' }).select(projection);
    if (!user) return res.status(400).json({error:'Insufficient funds. Refresh to check your balance.'});
    return res.json(user.practice);
  } catch {
    return res.status(503).json({error:'Practice account unavailable. Try again later.'});
  }
}
module.exports = { register, practice };
