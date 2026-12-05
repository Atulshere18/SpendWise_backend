
const mongoose = require("mongoose");

const savingsGoalSchema = new mongoose.Schema(
  {
    goalId: {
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
    },

    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },

    currency: {
      type: String,
      required: true,
      uppercase: true,
      match: /^[A-Z]{3}$/,
    },

    targetAmountMinor: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isSafeInteger,
    },

    currentAmountMinor: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: Number.isSafeInteger,
    },

    targetDate: {
      type: Date,
      default: null,
    },

    status: {
      type: Number,
      enum: [0, 1, 2], // 0 active, 1 completed, 2 archived
      default: 0,
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    strict: true,
  }
);

savingsGoalSchema.index({ goalId: 1 }, { unique: true });

savingsGoalSchema.index({
  userId: 1,
  status: 1,
  createdAt: -1,
});

savingsGoalSchema.index({
  userId: 1,
  targetDate: 1,
});

module.exports = mongoose.model("SavingsGoal", savingsGoalSchema);
