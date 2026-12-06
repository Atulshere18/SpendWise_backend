const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const rateLimit = require("express-rate-limit");
const connectDB = require("./config/db");
const { isAllowedOrigin } = require("./utils/originUtils");
const authRoutes = require("./routes/authRoutes");
const accountRoutes = require("./routes/accountRoutes");
const transactionRoutes = require("./routes/transactionRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const budgetRoutes = require("./routes/budgetRoutes");
const recurringTransactionRoutes = require("./routes/recurringTransactionRoutes");
const analyticsRoutes = require("./routes/analyticsRoutes");
const savingsGoalRoutes = require("./routes/savingsGoalRoutes");
const exportRoutes = require("./routes/exportRoutes");

const app = express();

// Vercel runs Express behind a trusted proxy. This also lets express-rate-limit
// read the forwarded client IP safely instead of emitting proxy warnings.
app.set("trust proxy", 1);

// Security headers
app.use(helmet());

// CORS configuration. CLIENT_URL and CLIENT_URLS contain frontend origins only.
app.use(
  cors({
    origin(origin, callback) {
      // Requests from server-side clients may not include an Origin header.
      if (!origin || isAllowedOrigin(origin)) {
        return callback(null, true);
      }

      return callback(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// Request parsing
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(cookieParser());

// Vercel can load this Express app directly without running src/server.js.
// Establish the MongoDB connection inside each serverless function instance
// before any database-backed route executes. The connection helper reuses
// an existing connection and an in-flight connection promise.
app.use("/api/v1", async (req, res, next) => {
  if (req.path === "/health" || req.path === "/test-route") {
    return next();
  }

  try {
    await connectDB();
    return next();
  } catch (error) {
    console.error("[MongoDB] Request could not connect to database:", error.message);
    return res.status(503).json({
      success: false,
      message: "Database connection unavailable",
    });
  }
});

// General API rate limiting
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 200,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});

app.use("/api", apiLimiter);
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/accounts", accountRoutes);
app.use("/api/v1/transactions", transactionRoutes);
app.use("/api/v1/dashboard", dashboardRoutes);
app.use("/api/v1/budgets", budgetRoutes);
app.use("/api/v1/savings-goals", savingsGoalRoutes);
app.use("/api/v1/analytics", analyticsRoutes);
app.use("/api/v1/export", exportRoutes);
app.use(
  "/api/v1/recurring-transactions",
  recurringTransactionRoutes
);

// Health check actively verifies/re-establishes MongoDB connectivity.
app.get("/api/v1/health", async (req, res) => {
  try {
    await connectDB();

    return res.status(200).json({
      success: true,
      message: "SpendWise API and database are healthy",
      data: {
        api: "running",
        database: "connected",
        environment: process.env.NODE_ENV,
      },
    });
  } catch (error) {
    console.error("[Health Check] MongoDB connection failed:", error.message);

    return res.status(503).json({
      success: false,
      message: "Database connection unavailable",
      data: {
        api: "running",
        database: "disconnected",
        environment: process.env.NODE_ENV,
      },
    });
  }
});

app.get("/api/v1/test-route", (req, res) => {
  res.status(200).json({
    success: true,
    message: "App route is working",
  });
});

// Handle unknown routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Centralized error handler
app.use((err, req, res, next) => {
  console.error("[API Error]", err);

  res.status(err.status || 500).json({
    success: false,
    message:
      process.env.NODE_ENV === "production"
        ? "Internal server error"
        : err.message || "Internal server error",
  });
});

module.exports = app;
