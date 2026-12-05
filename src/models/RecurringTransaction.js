
const mongoose = require("mongoose");

const {
  TRANSACTION_TYPE,
  CATEGORY_SOURCE,
  RECURRENCE_FREQUENCY,
  RECURRING_STATUS,
} = require("../constants/codes");

const recurringTransactionSchema = new mongoose.Schema(
  {
    recurringTransactionId: {
      type: Number,
      required: true,
      unique: true,
      immutable: true,
      min: 1,
      validate: Number.isSafeInteger,
    },

    userId: {
      type: Number,
      required: true,
      immutable: true,
      min: 1,
      validate: Number.isSafeInteger,
      index: true,
    },

    transactionType: {
      type: Number,
      required: true,
      enum: [TRANSACTION_TYPE.EXPENSE, TRANSACTION_TYPE.INCOME],
    },

    amountMinor: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isSafeInteger,
    },

    currency: {
      type: String,
      required: true,
      uppercase: true,
      match: /^[A-Z]{3}$/,
    },

    accountId: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isSafeInteger,
    },

    categoryId: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isSafeInteger,
    },

    categorySource: {
      type: Number,
      required: true,
      enum: Object.values(CATEGORY_SOURCE),
    },

    note: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },

    frequency: {
      type: Number,
      required: true,
      enum: Object.values(RECURRENCE_FREQUENCY),
    },

    interval: {
      type: Number,
      required: true,
      default: 1,
      min: 1,
      max: 365,
      validate: Number.isSafeInteger,
    },

    startDate: {
      type: Date,
      required: true,
    },

    endDate: {
      type: Date,
      default: null,
    },

    nextRunAt: {
      type: Date,
      required: true,
      index: true,
    },

    lastRunAt: {
      type: Date,
      default: null,
    },

    timezone: {
      type: String,
      required: true,
      default: "Asia/Kolkata",
    },

    dayOfWeek: {
      type: Number,
      min: 0,
      max: 6,
      default: null,
    },

    dayOfMonth: {
      type: Number,
      min: 1,
      max: 31,
      default: null,
    },

    status: {
      type: Number,
      required: true,
      enum: Object.values(RECURRING_STATUS),
      default: RECURRING_STATUS.ACTIVE,
    },

    generatedCount: {
      type: Number,
      default: 0,
      min: 0,
      validate: Number.isSafeInteger,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    strict: true,
  }
);

// Cross-field validation
recurringTransactionSchema.pre("validate", function () {
  if (this.endDate && this.endDate < this.startDate) {
    this.invalidate(
      "endDate",
      "End date cannot be earlier than start date."
    );
  }

  if (
    this.frequency === RECURRENCE_FREQUENCY.WEEKLY &&
    this.dayOfWeek === null
  ) {
    this.invalidate(
      "dayOfWeek",
      "Day of week is required for weekly recurrence."
    );
  }

  if (
    this.frequency === RECURRENCE_FREQUENCY.MONTHLY &&
    this.dayOfMonth === null
  ) {
    this.invalidate(
      "dayOfMonth",
      "Day of month is required for monthly recurrence."
    );
  }

  if (
    this.frequency !== RECURRENCE_FREQUENCY.WEEKLY &&
    this.dayOfWeek !== null
  ) {
    this.invalidate(
      "dayOfWeek",
      "Day of week is only applicable to weekly recurrence."
    );
  }

  if (
    this.frequency !== RECURRENCE_FREQUENCY.MONTHLY &&
    this.dayOfMonth !== null
  ) {
    this.invalidate(
      "dayOfMonth",
      "Day of month is only applicable to monthly recurrence."
    );
  }
});

// Index for scheduler queries
recurringTransactionSchema.index({
  status: 1,
  nextRunAt: 1,
});

// User's recurring transactions
recurringTransactionSchema.index({
  userId: 1,
  status: 1,
  createdAt: -1,
});

module.exports = mongoose.model(
  "RecurringTransaction",
  recurringTransactionSchema
);
