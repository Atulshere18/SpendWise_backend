
const mongoose = require("mongoose");

const savingsGoalAllocationSchema = new mongoose.Schema(
  {
    allocationId: {
      type: Number,
      required: true,
      unique: true,
      immutable: true,
      min: 1,
      validate: Number.isSafeInteger,
    },

    goalId: {
      type: Number,
      required: true,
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
    },

    accountId: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isSafeInteger,
    },

    operation: {
      type: Number,
      required: true,
      enum: [0, 1], // 0 contribution, 1 withdrawal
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

    note: {
      type: String,
      trim: true,
      maxlength: 250,
      default: "",
    },

    date: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    strict: true,
  }
);

savingsGoalAllocationSchema.index(
  { allocationId: 1 },
  { unique: true }
);

savingsGoalAllocationSchema.index({
  userId: 1,
  goalId: 1,
  date: -1,
});

savingsGoalAllocationSchema.index({
  userId: 1,
  accountId: 1,
  date: -1,
});

module.exports = mongoose.model(
  "SavingsGoalAllocation",
  savingsGoalAllocationSchema
);
