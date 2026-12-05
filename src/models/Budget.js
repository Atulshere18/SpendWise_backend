
const mongoose = require("mongoose");
const { BUDGET_TYPE, CATEGORY_SOURCE, STATUS } = require("../constants/codes");

const budgetSchema = new mongoose.Schema(
  {
    budgetId: {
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

    budgetType: {
      type: Number,
      required: true,
      enum: Object.values(BUDGET_TYPE),
    },

    categoryId: {
      type: Number,
      min: 1,
      validate: Number.isSafeInteger,
    },

    categorySource: {
      type: Number,
      enum: Object.values(CATEGORY_SOURCE),
    },

    currency: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      match: /^[A-Z]{3}$/,
    },

    amountMinor: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isSafeInteger,
    },

    periodYear: {
      type: Number,
      required: true,
      min: 2000,
      max: 9999,
      validate: Number.isSafeInteger,
    },

    periodMonth: {
      type: Number,
      required: true,
      min: 1,
      max: 12,
      validate: Number.isSafeInteger,
    },

    status: {
      type: Number,
      required: true,
      enum: Object.values(STATUS),
      default: STATUS.ACTIVE,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    strict: true,
  }
);

// Overall budgets must not contain category information.
budgetSchema.pre("validate", function () {
  if (this.budgetType === BUDGET_TYPE.OVERALL) {
    if (this.categoryId != null || this.categorySource != null) {
      this.invalidate(
        "categoryId",
        "Overall budgets cannot have a category."
      );
    }
  }

  if (this.budgetType === BUDGET_TYPE.CATEGORY) {
    if (this.categoryId == null || this.categorySource == null) {
      this.invalidate(
        "categoryId",
        "Category budgets require a category ID and source."
      );
    }
  }
});

// One active overall budget per user, currency and month.
budgetSchema.index(
  {
    userId: 1,
    currency: 1,
    periodYear: 1,
    periodMonth: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      budgetType: BUDGET_TYPE.OVERALL,
      status: STATUS.ACTIVE,
    },
    name: "unique_active_overall_budget",
  }
);

// One active budget per category, currency and month.
budgetSchema.index(
  {
    userId: 1,
    categoryId: 1,
    categorySource: 1,
    currency: 1,
    periodYear: 1,
    periodMonth: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      budgetType: BUDGET_TYPE.CATEGORY,
      status: STATUS.ACTIVE,
    },
    name: "unique_active_category_budget",
  }
);

budgetSchema.index(
  { userId: 1, periodYear: 1, periodMonth: 1, status: 1 },
  { name: "budget_period_lookup" }
);

module.exports =
  mongoose.models.Budget || mongoose.model("Budget", budgetSchema);
