
require("dotenv").config();

const app = require("./app");
const connectDB = require("./config/db");
const { validateEnv } = require("./config/env");

const {
  processDueRecurringTransactions,
} = require("./jobs/recurringTransactionJob");

const RECURRING_JOB_INTERVAL = 60 * 1000; // 1 minute

const startRecurringTransactionScheduler = () => {
  const runScheduler = async () => {
    try {
      const result = await processDueRecurringTransactions();

      if (result.skipped) {
        return;
      }

      if (
        result.schedulesFound > 0 ||
        result.errors > 0
      ) {
        console.log("[Recurring Scheduler]", result);
      }
    } catch (error) {
      console.error(
        "[Recurring Scheduler] Execution failed:",
        error.message
      );
    }
  };

  // Process overdue transactions immediately on startup.
  runScheduler();

  // Check for due transactions every minute.
  const interval = setInterval(
    runScheduler,
    RECURRING_JOB_INTERVAL
  );

  // Allow Node.js to exit naturally if nothing else keeps it alive.
  interval.unref();

  console.log("[Recurring Scheduler] Started.");
};

const startServer = async () => {
  try {
    validateEnv();

    await connectDB();

    // Start scheduler only after MongoDB connects.
    startRecurringTransactionScheduler();

    const PORT = process.env.PORT || 5000;

    app.listen(PORT, () => {
      console.log(`SpendWise API running on port ${PORT}`);
      console.log(`Environment: ${process.env.NODE_ENV}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error.message);
    process.exit(1);
  }
};

startServer();
