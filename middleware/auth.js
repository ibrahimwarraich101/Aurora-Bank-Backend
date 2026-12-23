const { asyncLocalStorage } = require("../db");
const jwt = require("jsonwebtoken");

const authenticate = (req, res, next, practice) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1]; // Bearer <token>

  if (!token) {
    return res.status(401).json({ error: "Access denied. No token provided." });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || "dev_secret_key");
    if (practice !== (decoded.role === 'practice')) return res.status(403).json({error: "Access denied."});
    req.user = decoded; // { id, name, email, role }
    if (decoded.isGuest) {
      if (!/^[a-f0-9]{32}$/.test(decoded.guestId) || !decoded.exp) {
        return res.status(401).json({ error: "Please start a new guest session." });
      }
      return asyncLocalStorage.run({
        guestId: decoded.guestId, expiresAt: new Date(decoded.exp * 1000)
      }, next);
    }
    next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired token." });
  }
};

const verifyToken = (req, res, next) => authenticate(req, res, next, false);
const verifyPractice = (req, res, next) => authenticate(req, res, next, true);

const requireAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== "admin") {
    return res.status(403).json({ error: "Access denied. Admin only." });
  }
  next();
};

const requireEmployee = (req, res, next) => {
  if (!req.user || (req.user.role !== "employee" && req.user.role !== "admin")) {
    return res.status(403).json({ error: "Access denied." });
  }
  next();
};

module.exports = { verifyToken, verifyPractice, requireAdmin, requireEmployee };
