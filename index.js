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
const { connectDB, mongoose } = require("./db");

app.get("/", (req, res) => res.send("Aurora Bank CBS Backend running!"));

app.use(async (req, res, next) => {
  if (process.env.NODE_ENV === "production" && !process.env.AURORA_MONGODB_URI && !process.env.MONGODB_URI) {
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

// A readiness check must reach MongoDB even on a warm function instance.
app.get("/health", async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    await mongoose.connection.db.command({ ping: 1 }, { timeoutMS: 5000 });
    res.json({ ready: true });
  } catch {
    res.status(503).json({ ready: false });
  }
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
