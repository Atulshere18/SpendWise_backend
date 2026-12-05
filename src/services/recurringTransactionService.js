
const mongoose = require("mongoose");

const RecurringTransaction = require("../models/RecurringTransaction");
const User = require("../models/User");
const Account = require("../models/Account");

const counterService = require("./counterService");

const { DEFAULT_CATEGORIES } = require("../constants/categories");

const {
  TRANSACTION_TYPE,
  CATEGORY_SOURCE,
  CATEGORY_STATUS,
  ACCOUNT_STATUS,
  RECURRENCE_FREQUENCY,
  RECURRING_STATUS,
} = require("../constants/codes");

const createError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const isSafePositiveInteger = (value) =>
  Number.isSafeInteger(value) && value > 0;

// Get calendar date parts in a specified timezone.
const getZonedParts = (date, timezone) => {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(date);

  return Object.fromEntries(
    parts
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, Number(part.value)])
  );
};

// Convert a local calendar date/time into a UTC Date.
const zonedDateTimeToUtc = (parts, timezone) => {
  const targetUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour || 0,
    parts.minute || 0,
    parts.second || 0
  );

  let guess = targetUtc;

  for (let i = 0; i < 3; i++) {
    const actual = getZonedParts(new Date(guess), timezone);

    const actualUtc = Date.UTC(
      actual.year,
      actual.month - 1,
      actual.day,
      actual.hour,
      actual.minute,
      actual.second
    );

    guess += targetUtc - actualUtc;
  }

  return new Date(guess);
};

const daysInMonth = (year, month) =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();

const addCalendarDays = (date, days) => {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
};

// Calculate the next scheduled occurrence.
const calculateNextRunAt = ({
  fromDate,
  frequency,
  interval = 1,
  timezone,
  dayOfWeek,
  dayOfMonth,
}) => {
  if (!Number.isSafeInteger(interval) || interval < 1) {
    throw createError(400, "Invalid recurrence interval.");
  }

  const current = getZonedParts(fromDate, timezone);

  let year = current.year;
  let month = current.month;
  let day = current.day;

  switch (frequency) {
    case RECURRENCE_FREQUENCY.DAILY: {
      const next = addCalendarDays(
        new Date(Date.UTC(year, month - 1, day)),
        interval
      );

      year = next.getUTCFullYear();
      month = next.getUTCMonth() + 1;
      day = next.getUTCDate();
      break;
    }

    case RECURRENCE_FREQUENCY.WEEKLY: {
      const currentDate = new Date(Date.UTC(year, month - 1, day));
      const currentDay = currentDate.getUTCDay();

      let daysUntil = (dayOfWeek - currentDay + 7) % 7;

      if (daysUntil === 0) {
        daysUntil = interval * 7;
      } else if (interval > 1) {
        daysUntil += (interval - 1) * 7;
      }

      const next = addCalendarDays(currentDate, daysUntil);

      year = next.getUTCFullYear();
      month = next.getUTCMonth() + 1;
      day = next.getUTCDate();
      break;
    }

    case RECURRENCE_FREQUENCY.MONTHLY: {
      const totalMonths =
        year * 12 + (month - 1) + interval;

      year = Math.floor(totalMonths / 12);
      month = (totalMonths % 12) + 1;
      day = Math.min(dayOfMonth, daysInMonth(year, month));
      break;
    }

    case RECURRENCE_FREQUENCY.YEARLY: {
      year += interval;
      day = Math.min(day, daysInMonth(year, month));
      break;
    }

    default:
      throw createError(400, "Invalid recurrence frequency.");
  }

  return zonedDateTimeToUtc(
    {
      year,
      month,
      day,
      hour: current.hour,
      minute: current.minute,
      second: current.second,
    },
    timezone
  );
};

// Validate account ownership and currency.
const validateAccount = async (userId, accountId, currency) => {
  const account = await Account.findOne({
    userId,
    accountId,
    status: ACCOUNT_STATUS.ACTIVE,
  }).lean();

  if (!account) {
    throw createError(404, "Active account not found.");
  }

  if (account.currency !== currency) {
    throw createError(
      400,
      "Recurring transaction currency must match the account currency."
    );
  }

  return account;
};

// Validate category ownership and transaction type.
const validateCategory = async (
  userId,
  categoryId,
  categorySource,
  transactionType
) => {
  const expectedCategoryType =
    transactionType === TRANSACTION_TYPE.EXPENSE ? 0 : 1;

  if (categorySource === CATEGORY_SOURCE.DEFAULT) {
    const category = DEFAULT_CATEGORIES.find(
      (item) =>
        item.categoryId === categoryId &&
        item.type === expectedCategoryType
    );

    if (!category) {
      throw createError(400, "Invalid default category.");
    }

    return category;
  }

  const user = await User.findOne({ userId })
    .select("customCategories")
    .lean();

  const category = user?.customCategories?.find(
    (item) =>
      item.categoryId === categoryId &&
      item.status === CATEGORY_STATUS.ACTIVE &&
      item.type === expectedCategoryType
  );

  if (!category) {
    throw createError(400, "Invalid or inactive custom category.");
  }

  return category;
};

const validateSchedule = (data) => {
  try {
    new Intl.DateTimeFormat("en-US", {
      timeZone: data.timezone,
    });
  } catch {
    throw createError(400, "Invalid timezone.");
  }

  if (
    data.frequency === RECURRENCE_FREQUENCY.WEEKLY &&
    !Number.isInteger(data.dayOfWeek)
  ) {
    throw createError(400, "Day of week is required.");
  }

  if (
    data.frequency === RECURRENCE_FREQUENCY.MONTHLY &&
    !Number.isInteger(data.dayOfMonth)
  ) {
    throw createError(400, "Day of month is required.");
  }

  if (data.endDate && data.endDate < data.startDate) {
    throw createError(400, "End date cannot be earlier than start date.");
  }
};

const createRecurringTransaction = async (userId, data) => {
  const user = await User.findOne({ userId }).select("timezone").lean();

  if (!user) {
    throw createError(404, "User not found.");
  }

  const timezone = data.timezone || user.timezone || "Asia/Kolkata";

  const schedule = {
    ...data,
    timezone,
  };

  validateSchedule(schedule);

  await validateAccount(
    userId,
    data.accountId,
    data.currency
  );

  await validateCategory(
    userId,
    data.categoryId,
    data.categorySource,
    data.transactionType
  );

  const now = new Date();

  // If the start date is in the future, use it.
  // Otherwise calculate the next occurrence after now.
  const nextRunAt =
    data.startDate > now
      ? data.startDate
      : calculateNextRunAt({
          fromDate: now,
          frequency: data.frequency,
          interval: data.interval,
          timezone,
          dayOfWeek: data.dayOfWeek,
          dayOfMonth: data.dayOfMonth,
        });

  if (data.endDate && nextRunAt > data.endDate) {
    throw createError(
      400,
      "No scheduled occurrence falls within the selected date range."
    );
  }

  const recurringTransactionId =
    await counterService.getNextSequence("recurringTransactions");

  const recurringTransaction = await RecurringTransaction.create({
    ...schedule,
    userId,
    recurringTransactionId,
    nextRunAt,
    status: RECURRING_STATUS.ACTIVE,
  });

  return recurringTransaction;
};

const listRecurringTransactions = async (userId, filters = {}) => {
  const query = { userId };

  if (filters.status !== undefined) {
    query.status = filters.status;
  }

  if (filters.frequency !== undefined) {
    query.frequency = filters.frequency;
  }

  return RecurringTransaction.find(query)
    .sort({ createdAt: -1 })
    .lean();
};

const getRecurringTransactionById = async (
  userId,
  recurringTransactionId
) => {
  const recurringTransaction = await RecurringTransaction.findOne({
    userId,
    recurringTransactionId,
  }).lean();

  if (!recurringTransaction) {
    throw createError(404, "Recurring transaction not found.");
  }

  return recurringTransaction;
};

const updateRecurringTransaction = async (
  userId,
  recurringTransactionId,
  data
) => {
  const existing = await RecurringTransaction.findOne({
    userId,
    recurringTransactionId,
  });

  if (!existing) {
    throw createError(404, "Recurring transaction not found.");
  }

  if (
    existing.status === RECURRING_STATUS.COMPLETED ||
    existing.status === RECURRING_STATUS.CANCELLED
  ) {
    throw createError(
      400,
      "Completed or cancelled schedules cannot be updated."
    );
  }

  const updated = {
    ...existing.toObject(),
    ...data,
  };

  validateSchedule(updated);

  await validateAccount(
    userId,
    updated.accountId,
    updated.currency
  );

  await validateCategory(
    userId,
    updated.categoryId,
    updated.categorySource,
    updated.transactionType
  );

  const scheduleChanged = [
    "frequency",
    "interval",
    "startDate",
    "dayOfWeek",
    "dayOfMonth",
    "timezone",
  ].some((field) =>
    Object.prototype.hasOwnProperty.call(data, field)
  );

  if (scheduleChanged) {
    const now = new Date();

    const referenceDate =
      updated.startDate > now ? updated.startDate : now;

    updated.nextRunAt =
      referenceDate > now
        ? referenceDate
        : calculateNextRunAt({
            fromDate: referenceDate,
            frequency: updated.frequency,
            interval: updated.interval,
            timezone: updated.timezone,
            dayOfWeek: updated.dayOfWeek,
            dayOfMonth: updated.dayOfMonth,
          });
  }

  if (updated.endDate && updated.nextRunAt > updated.endDate) {
    throw createError(400, "Next run date exceeds the end date.");
  }

  Object.assign(existing, data);

  if (scheduleChanged) {
    existing.nextRunAt = updated.nextRunAt;
  }

  await existing.save();

  return existing;
};

const updateRecurringStatus = async (
  userId,
  recurringTransactionId,
  newStatus
) => {
  const recurringTransaction = await RecurringTransaction.findOne({
    userId,
    recurringTransactionId,
  });

  if (!recurringTransaction) {
    throw createError(404, "Recurring transaction not found.");
  }

  if (
    recurringTransaction.status === RECURRING_STATUS.COMPLETED ||
    recurringTransaction.status === RECURRING_STATUS.CANCELLED
  ) {
    throw createError(
      400,
      "Completed or cancelled schedules cannot change status."
    );
  }

  recurringTransaction.status = newStatus;

  await recurringTransaction.save();

  return recurringTransaction;
};

const pauseRecurringTransaction = (userId, id) =>
  updateRecurringStatus(userId, id, RECURRING_STATUS.PAUSED);

const resumeRecurringTransaction = (userId, id) =>
  updateRecurringStatus(userId, id, RECURRING_STATUS.ACTIVE);

const cancelRecurringTransaction = (userId, id) =>
  updateRecurringStatus(userId, id, RECURRING_STATUS.CANCELLED);

module.exports = {
  calculateNextRunAt,
  createRecurringTransaction,
  listRecurringTransactions,
  getRecurringTransactionById,
  updateRecurringTransaction,
  pauseRecurringTransaction,
  resumeRecurringTransaction,
  cancelRecurringTransaction,
};
