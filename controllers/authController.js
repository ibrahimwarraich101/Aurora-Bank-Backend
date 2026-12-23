const User = require("../models/userModel");
const AuditLog = require("../models/auditLogModel");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { setupGuestSession } = require("../utils/guestUtils");

const guestLogin = async (req, res) => {
  try {
    const { role } = req.body;
    if (!role || !['admin', 'employee'].includes(role)) {
      return res.status(400).json({ error: "Role must be admin or employee" });
    }

    const { guestUser, guestId } = await setupGuestSession(role);

    const token = jwt.sign(
      { id: guestUser.id, name: guestUser.name, email: guestUser.email, role: guestUser.role, isGuest: true, guestId },
      process.env.JWT_SECRET || "dev_secret_key",
      { expiresIn: "2h" }
    );

    res.json({
      success: true,
      token,
      user: { ...guestUser, isGuest: true }
    });
  } catch (err) {
    console.error("Guest Login error:", err);
    res.status(500).json({ error: "Failed to initialize guest session" });
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    const UserModel = User.get();

    if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
      return res.status(400).json({ error: "Username/email and password are required" });
    }

    const user = await UserModel.findOne({
      $or: [{ email: email.trim().toLowerCase() }, { username: email }, { email }],
      is_active: true
    });

    if (!user) {
      return res.status(401).json({ error: "Invalid username/email or password" });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(401).json({ error: "Invalid username/email or password" });
    }

    const token = jwt.sign(
      { id: user._id, name: user.name, email: user.email, role: user.role },
      process.env.JWT_SECRET || "dev_secret_key",
      { expiresIn: "8h" }
    );

    if (user.role !== 'practice') await AuditLog.logOperation({
      Operation: 'LOGIN',
      TableAffected: 'users',
      User: user.email,
      RecordID: user._id,
      Details: `${user.role} '${user.name}' logged in`
    });

    res.json({
      success: true,
      token,
      user: { id: user._id, name: user.name, email: user.email, role: user.role }
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
};

const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const userId = req.user.id;
    const UserModel = User.get();

    const user = await UserModel.findById(userId);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);

    if (!isMatch) {
      return res.status(401).json({ error: "Incorrect current password" });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    user.resetDigest = user.resetExpires = undefined;
    await user.save();

    await AuditLog.logOperation({
      Operation: 'UPDATE',
      TableAffected: 'users',
      User: user.email,
      RecordID: user._id,
      Details: "Password changed"
    });

    res.json({ success: true, message: "Password updated successfully" });
  } catch (err) {
    console.error("Change password error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
};

const updateProfile = async (req, res) => {
  try {
    const { name, email } = req.body;
    const userId = req.user.id;
    const UserModel = User.get();

    if (email) {
      const existing = await UserModel.findOne({ email, _id: { $ne: userId } });
      if (existing) {
        return res.status(400).json({ error: "Email already in use" });
      }
    }

    const updatedUser = await UserModel.findByIdAndUpdate(
      userId,
      { $set: { name, email } },
      { new: true }
    ).select('-password');

    res.json({ success: true, user: { id: updatedUser._id, name: updatedUser.name, role: updatedUser.role, email: updatedUser.email, isGuest: !!req.user.isGuest } });
  } catch (err) {
    console.error("Update profile error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
};

const crypto = require("node:crypto");
const mail = require("../utils/emailService");
const digest = token => crypto.createHash("sha256").update(token).digest("hex");

const forgotPassword = async (req, res) => {
  const { email } = req.body;
  if (typeof email !== "string" || !email.trim()) {
    return res.status(400).json({ error: "Enter an email address." });
  }
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    return res.status(503).json({ error: "Password recovery is unavailable." });
  }
  try {
    const token = crypto.randomBytes(32).toString("hex");
    const user = await User.get().findOneAndUpdate(
      { email: email.trim(), is_active: true },
      { $set: { resetDigest: digest(token), resetExpires: new Date(Date.now() + 3600000) } }
    );
    if (user) {
      const url = new URL("/reset-password", process.env.FRONTEND_URL || "https://aurora-bankfrontend.vercel.app");
      url.hash = token;
      await mail.sendForgotPasswordEmail(user.email, url.href);
    }
    res.json({ success: true });
  } catch {
    res.status(503).json({ error: "Unable to send reset instructions. Please try again later." });
  }
};

const resetPassword = async (req, res) => {
  const { token, password } = req.body;
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token) ||
      typeof password !== "string" || password.length < 12 || Buffer.byteLength(password) > 72) {
    return res.status(400).json({ error: "Check your link and use a password of at least 12 characters (72 bytes maximum)." });
  }
  try {
    const user = await User.get().findOneAndUpdate(
      { resetDigest: digest(token), resetExpires: { $gt: new Date() }, is_active: true },
      { $set: { password: await bcrypt.hash(password, 10) }, $unset: { resetDigest: 1, resetExpires: 1 } }
    );
    if (!user) return res.status(400).json({ error: "This reset link is invalid or expired." });
    res.json({ success: true });
  } catch {
    res.status(503).json({ error: "Unable to reset password." });
  }
};

module.exports = { login, changePassword, updateProfile, forgotPassword, resetPassword, guestLogin };
