const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");

dotenv.config();
const app = express();
const PORT = process.env.PORT || 5000;

// Update CORS to allow both local testing and production URLs
const allowedOrigins = [
  "http://localhost:5173",
  "https://aurora-bankfrontend.vercel.app",
  "https://bank-aurora.vercel.app"
];

app.use(cors({
  origin: function (origin, callback) {
    // Allow requests with no origin (like Render's health checks, mobile apps, or curl)
    if (!origin) return callback(null, true);
    
    if (allowedOrigins.indexOf(origin) !== -1 || process.env.NODE_ENV !== 'production') {
      return callback(null, true);
    } else {
      const msg = 'The CORS policy for this site does not allow access from the specified Origin.';
      return callback(new Error(msg), false);
    }
  },
  credentials: true
}));

app.use(express.json());

// Import routes
const customerRoutes = require("./routes/customerRoutes");
const accountRoutes = require("./routes/accountRoutes");
const transactionRoutes = require("./routes/transactionRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const auditLogRoutes = require("./routes/auditLogRoutes");
const authRoutes = require("./routes/authRoutes");
const employeeRoutes = require("./routes/employeeRoutes");
const adminRoutes = require("./routes/adminRoutes");
const { connectDB, asyncLocalStorage } = require("./db");
const cron = require("node-cron");
const { cleanupGuestSessions } = require("./utils/guestUtils");

app.get("/", (req, res) => res.send("Aurora Bank CBS Backend running!"));

app.use(async (req, res, next) => {
  if (process.env.NODE_ENV === "production" && !process.env.MONGODB_URI) {
    return res.status(503).json({ error: "Database configuration unavailable." });
  }
  try {
    await connectDB();
  } catch (error) {
    console.error("Database unavailable", error.name, error.code);
    return res.status(503).json({ error: "Database unavailable. Please try again shortly." });
  }
  if (process.env.NODE_ENV === "production" && !process.env.JWT_SECRET) {
    return res.status(503).json({ error: "Authentication service unavailable." });
  }
  next();
});

// Extract Guest Session ID globally
app.use((req, res, next) => {
  let guestDbName = null;
  const authHeader = req.headers.authorization;
  const publicAuth = /^\/auth\/(login|guest|forgot-password|reset-password)\/?$/i.test(req.path);
  if (!publicAuth && authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    try {
      const jwt = require('jsonwebtoken');
      const payload = jwt.verify(token, process.env.JWT_SECRET || 'dev_secret_key');
      if (payload.guestDbName) {
        guestDbName = payload.guestDbName;
      }
    } catch(e) {}
  }
  
  asyncLocalStorage.run({ guestDbName }, () => {
    next();
  });
});

// Run cleanup job every 30 minutes
if (!process.env.VERCEL) cron.schedule("*/30 * * * *", () => {
  console.log("🧹 Running scheduled guest session cleanup...");
  cleanupGuestSessions();
});

// Assign routes
app.use("/customers", customerRoutes);
app.use("/accounts", accountRoutes);
app.use("/transactions", transactionRoutes);
app.use("/dashboard", dashboardRoutes);
app.use("/audit-logs", auditLogRoutes);
app.use("/auth", authRoutes);
app.use("/employees", employeeRoutes);
app.use("/admin", adminRoutes);

// Start server
if (require.main === module && !process.env.VERCEL) {
  app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
}

module.exports = app;
