
const RecurringTransaction = require("../models/RecurringTransaction");
const Transaction = require("../models/Transaction");

const transactionService = require("../services/transactionService");
const recurringTransactionService = require("../services/recurringTransactionService");

const {
  RECURRING_STATUS,
} = require("../constants/codes");

const BATCH_LIMIT = 100;
const MAX_CATCH_UP_PER_SCHEDULE = 100;

let isRunning = false;

const isDuplicateKeyError = (error) =>
  error?.code === 11000;

const generateOccurrence = async (schedule, occurrenceAt) => {
  try {
    await transactionService.createTransaction(schedule.userId, {
      type: schedule.transactionType,
      amountMinor: schedule.amountMinor,
      currency: schedule.currency,
      accountId: schedule.accountId,
      categoryId: schedule.categoryId,
      categorySource: schedule.categorySource,
      note: schedule.note || "",
      date: occurrenceAt,
      recurringTransactionId: schedule.recurringTransactionId,
      recurrenceOccurrenceAt: occurrenceAt,
    });
  } catch (error) {
    // A duplicate occurrence is safe only if the transaction
    // already exists for this exact schedule and occurrence.
    if (!isDuplicateKeyError(error)) {
      throw error;
    }

    const existing = await Transaction.findOne({
      userId: schedule.userId,
      recurringTransactionId: schedule.recurringTransactionId,
      recurrenceOccurrenceAt: occurrenceAt,
    }).lean();

    if (!existing) {
      throw error;
    }
  }
};

const advanceSchedule = async (schedule, occurrenceAt) => {
  const nextRunAt =
    recurringTransactionService.calculateNextRunAt({
      fromDate: occurrenceAt,
      frequency: schedule.frequency,
      interval: schedule.interval,
      timezone: schedule.timezone,
      dayOfWeek: schedule.dayOfWeek,
      dayOfMonth: schedule.dayOfMonth,
    });

  const isCompleted =
    schedule.endDate && nextRunAt > schedule.endDate;

  const updated = await RecurringTransaction.findOneAndUpdate(
    {
      _id: schedule._id,
      userId: schedule.userId,
      status: RECURRING_STATUS.ACTIVE,
      nextRunAt: occurrenceAt,
    },
    {
      $set: {
        lastRunAt: occurrenceAt,
        nextRunAt: isCompleted ? occurrenceAt : nextRunAt,
        ...(isCompleted
          ? { status: RECURRING_STATUS.COMPLETED }
          : {}),
      },
      $inc: {
        generatedCount: 1,
      },
    },
    {
      returnDocument: "after",
      runValidators: true,
    }
  ).lean();

  return updated;
};

const processSchedule = async (initialSchedule, now) => {
  let schedule = initialSchedule;
  let processed = 0;

  while (
    schedule.status === RECURRING_STATUS.ACTIVE &&
    schedule.nextRunAt <= now &&
    processed < MAX_CATCH_UP_PER_SCHEDULE
  ) {
    const occurrenceAt = new Date(schedule.nextRunAt);

    await generateOccurrence(schedule, occurrenceAt);

    const updated = await advanceSchedule(
      schedule,
      occurrenceAt
    );

    // Another scheduler instance may have advanced this schedule.
    if (!updated) {
      break;
    }

    schedule = updated;
    processed += 1;
  }

  return processed;
};

const processDueRecurringTransactions = async () => {
  if (isRunning) {
    return {
      skipped: true,
      reason: "Previous scheduler run is still active.",
    };
  }

  isRunning = true;

  const result = {
    schedulesFound: 0,
    occurrencesGeneratedOrRecovered: 0,
    errors: 0,
  };

  try {
    const now = new Date();

    const schedules = await RecurringTransaction.find({
      status: RECURRING_STATUS.ACTIVE,
      nextRunAt: { $lte: now },
    })
      .sort({ nextRunAt: 1 })
      .limit(BATCH_LIMIT)
      .lean();

    result.schedulesFound = schedules.length;

    for (const schedule of schedules) {
      try {
        const processed = await processSchedule(schedule, now);

        result.occurrencesGeneratedOrRecovered += processed;
      } catch (error) {
        result.errors += 1;

        console.error(
          `[Recurring Scheduler] Schedule ${schedule.recurringTransactionId} failed:`,
          error
        );
      }
    }

    return result;
  } finally {
    isRunning = false;
  }
};

module.exports = {
  processDueRecurringTransactions,
};
