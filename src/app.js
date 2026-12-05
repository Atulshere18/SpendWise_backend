
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const rateLimit = require("express-rate-limit");
const mongoose = require("mongoose");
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
// Health check
app.get("/api/v1/health", (req, res) => {
  const isDatabaseConnected =
    mongoose.connection.readyState === 1;

  res.status(isDatabaseConnected ? 200 : 503).json({
    success: isDatabaseConnected,
    message: isDatabaseConnected
      ? "SpendWise API and database are healthy"
      : "Database connection unavailable",
    data: {
      api: "running",
      database: isDatabaseConnected ? "connected" : "disconnected",
      environment: process.env.NODE_ENV,
    },
  });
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
  console.error(err);

  res.status(err.status || 500).json({
    success: false,
    message:
      process.env.NODE_ENV === "production"
        ? "Internal server error"
        : err.message || "Internal server error",
  });
});

module.exports = app;
