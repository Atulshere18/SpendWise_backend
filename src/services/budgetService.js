
const mongoose = require("mongoose");

const Budget = require("../models/Budget");
const User = require("../models/User");
const Transaction = require("../models/Transaction");

const { getNextSequence } = require("./counterService");
const { DEFAULT_CATEGORIES } = require("../constants/categories");

const {
  BUDGET_TYPE,
  CATEGORY_TYPE,
  CATEGORY_SOURCE,
  CATEGORY_STATUS,
  TRANSACTION_TYPE,
  STATUS,
} = require("../constants/codes");

const createError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const isSafePositiveInteger = (value) =>
  Number.isSafeInteger(value) && value > 0;

// Convert a local date/time in a timezone to UTC.
const zonedTimeToUtc = (year, month, day, timeZone) => {
  const target = Date.UTC(year, month - 1, day);

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(new Date(target));
  const values = {};

  for (const part of parts) {
    if (part.type !== "literal") {
      values[part.type] = Number(part.value);
    }
  }

  const representedAsUtc = Date.UTC(
    values.year,
    values.month - 1,
    values.day,
    values.hour,
    values.minute,
    values.second
  );

  return new Date(target - (representedAsUtc - target));
};

const getMonthRange = (year, month, timeZone) => {
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;

  return {
    start: zonedTimeToUtc(year, month, 1, timeZone),
    end: zonedTimeToUtc(nextYear, nextMonth, 1, timeZone),
  };
};

// Validate that a category exists and is an active expense category.
const validateExpenseCategory = async ({
  userId,
  categoryId,
  categorySource,
  session,
}) => {
  if (categorySource === CATEGORY_SOURCE.DEFAULT) {
    const category = DEFAULT_CATEGORIES.find(
      (item) =>
        item.categoryId === categoryId &&
        item.type === CATEGORY_TYPE.EXPENSE
    );

    if (!category) {
      throw createError(400, "Invalid default expense category.");
    }

    return category;
  }

  if (categorySource === CATEGORY_SOURCE.CUSTOM) {
    let query = User.findOne({
      userId,
      customCategories: {
        $elemMatch: {
          categoryId,
          type: CATEGORY_TYPE.EXPENSE,
          status: CATEGORY_STATUS.ACTIVE,
        },
      },
    }).select("customCategories");

    if (session) query = query.session(session);

    const user = await query;

    if (!user) {
      throw createError(
        400,
        "Custom expense category not found or inactive."
      );
    }

    return user.customCategories.find(
      (item) =>
        item.categoryId === categoryId &&
        item.type === CATEGORY_TYPE.EXPENSE &&
        item.status === CATEGORY_STATUS.ACTIVE
    );
  }

  throw createError(400, "Invalid category source.");
};

// Calculate spending for the selected month.
const getMonthlySpending = async ({
  userId,
  start,
  end,
  currency,
}) => {
  const match = {
    userId,
    status: STATUS.ACTIVE,
    type: {
      $in: [
        TRANSACTION_TYPE.EXPENSE,
        TRANSACTION_TYPE.REFUND,
      ],
    },
    date: {
      $gte: start,
      $lt: end,
    },
  };

  if (currency) {
    match.currency = currency;
  }

  const results = await Transaction.aggregate([
    { $match: match },
    {
      $group: {
        _id: {
          currency: "$currency",
          categoryId: "$categoryId",
          categorySource: "$categorySource",
        },
        expensesMinor: {
          $sum: {
            $cond: [
              { $eq: ["$type", TRANSACTION_TYPE.EXPENSE] },
              "$amountMinor",
              0,
            ],
          },
        },
        refundsMinor: {
          $sum: {
            $cond: [
              { $eq: ["$type", TRANSACTION_TYPE.REFUND] },
              "$amountMinor",
              0,
            ],
          },
        },
        transactionCount: { $sum: 1 },
      },
    },
  ]);

  return results;
};

const calculateBudgetUsage = (budget, spendingRows) => {
  const matchingRows =
    budget.budgetType === BUDGET_TYPE.OVERALL
      ? spendingRows.filter(
          (row) => row._id.currency === budget.currency
        )
      : spendingRows.filter(
          (row) =>
            row._id.currency === budget.currency &&
            row._id.categoryId === budget.categoryId &&
            row._id.categorySource === budget.categorySource
        );

  const expensesMinor = matchingRows.reduce(
    (total, row) => total + row.expensesMinor,
    0
  );

  const refundsMinor = matchingRows.reduce(
    (total, row) => total + row.refundsMinor,
    0
  );

  const spentMinor = expensesMinor - refundsMinor;

  if (
    !Number.isSafeInteger(expensesMinor) ||
    !Number.isSafeInteger(refundsMinor) ||
    !Number.isSafeInteger(spentMinor)
  ) {
    throw createError(
      500,
      "Budget calculation exceeded safe integer limits."
    );
  }

  const remainingMinor = budget.amountMinor - spentMinor;

  const percentageUsed =
    (spentMinor / budget.amountMinor) * 100;

  let warningLevel = null;

  if (percentageUsed >= 100) {
    warningLevel = 100;
  } else if (percentageUsed >= 90) {
    warningLevel = 90;
  } else if (percentageUsed >= 75) {
    warningLevel = 75;
  } else if (percentageUsed >= 50) {
    warningLevel = 50;
  }

  return {
    expensesMinor,
    refundsMinor,
    spentMinor,
    remainingMinor,
    percentageUsed: Number(percentageUsed.toFixed(2)),
    warningLevel,
    isExceeded: spentMinor > budget.amountMinor,
    transactionCount: matchingRows.reduce(
      (total, row) => total + row.transactionCount,
      0
    ),
  };
};

// CREATE BUDGET
const createBudget = async (userId, input) => {
  if (!isSafePositiveInteger(userId)) {
    throw createError(401, "Invalid user.");
  }

  let session;

  try {
    session = await mongoose.startSession();

    let createdBudget;

    await session.withTransaction(async () => {
      if (input.budgetType === BUDGET_TYPE.CATEGORY) {
        await validateExpenseCategory({
          userId,
          categoryId: input.categoryId,
          categorySource: input.categorySource,
          session,
        });
      }

      const budgetId = await getNextSequence("budgets", session);

      const [budget] = await Budget.create(
        [
          {
            ...input,
            budgetId,
            userId,
            status: STATUS.ACTIVE,
          },
        ],
        { session }
      );

      createdBudget = budget;
    });

    return createdBudget;
  } catch (error) {
    if (error.code === 11000) {
      throw createError(
        409,
        "An active budget already exists for this period."
      );
    }

    throw error;
  } finally {
    if (session) await session.endSession();
  }
};

// LIST BUDGETS WITH CALCULATED SPENDING
const listBudgets = async (userId, filters = {}) => {
  if (!isSafePositiveInteger(userId)) {
    throw createError(401, "Invalid user.");
  }

  const user = await User.findOne({ userId })
    .select("timezone")
    .lean();

  if (!user) {
    throw createError(404, "User not found.");
  }

  const now = new Date();

  const dateParts = new Intl.DateTimeFormat("en-US", {
    timeZone: user.timezone || "UTC",
    year: "numeric",
    month: "numeric",
  }).formatToParts(now);

  const currentYear = Number(
    dateParts.find((part) => part.type === "year").value
  );

  const currentMonth = Number(
    dateParts.find((part) => part.type === "month").value
  );

  const periodYear = filters.periodYear ?? currentYear;
  const periodMonth = filters.periodMonth ?? currentMonth;

  const query = {
    userId,
    status: STATUS.ACTIVE,
    periodYear,
    periodMonth,
  };

  if (filters.currency) {
    query.currency = filters.currency;
  }

  if (filters.budgetType !== undefined) {
    query.budgetType = filters.budgetType;
  }

  const budgets = await Budget.find(query)
    .sort({ budgetType: 1, budgetId: 1 })
    .lean();

  const { start, end } = getMonthRange(
    periodYear,
    periodMonth,
    user.timezone || "UTC"
  );

  const spendingRows = await getMonthlySpending({
    userId,
    start,
    end,
    currency: filters.currency,
  });

  return budgets.map((budget) => ({
    ...budget,
    usage: calculateBudgetUsage(budget, spendingRows),
  }));
};

// GET ONE BUDGET
const getBudgetById = async (userId, budgetId) => {
  if (
    !isSafePositiveInteger(userId) ||
    !isSafePositiveInteger(budgetId)
  ) {
    throw createError(400, "Invalid user or budget ID.");
  }

  const budget = await Budget.findOne({
    userId,
    budgetId,
    status: STATUS.ACTIVE,
  }).lean();

  if (!budget) {
    throw createError(404, "Budget not found.");
  }

  const user = await User.findOne({ userId })
    .select("timezone")
    .lean();

  const { start, end } = getMonthRange(
    budget.periodYear,
    budget.periodMonth,
    user?.timezone || "UTC"
  );

  const spendingRows = await getMonthlySpending({
    userId,
    start,
    end,
    currency: budget.currency,
  });

  return {
    ...budget,
    usage: calculateBudgetUsage(budget, spendingRows),
  };
};

// UPDATE BUDGET LIMIT
const updateBudget = async (userId, budgetId, input) => {
  if (
    !isSafePositiveInteger(userId) ||
    !isSafePositiveInteger(budgetId)
  ) {
    throw createError(400, "Invalid user or budget ID.");
  }

  const budget = await Budget.findOneAndUpdate(
    {
      userId,
      budgetId,
      status: STATUS.ACTIVE,
    },
    {
      $set: {
        amountMinor: input.amountMinor,
      },
    },
    {
      new: true,
      runValidators: true,
    }
  );

  if (!budget) {
    throw createError(404, "Budget not found.");
  }

  return budget;
};

// SOFT DELETE BUDGET
const deleteBudget = async (userId, budgetId) => {
  if (
    !isSafePositiveInteger(userId) ||
    !isSafePositiveInteger(budgetId)
  ) {
    throw createError(400, "Invalid user or budget ID.");
  }

  const budget = await Budget.findOneAndUpdate(
    {
      userId,
      budgetId,
      status: STATUS.ACTIVE,
    },
    {
      $set: {
        status: STATUS.DELETED,
      },
    },
    {
      new: true,
    }
  );

  if (!budget) {
    throw createError(404, "Budget not found.");
  }

  return {
    budgetId: budget.budgetId,
    message: "Budget deleted successfully.",
  };
};

module.exports = {
  createBudget,
  listBudgets,
  getBudgetById,
  updateBudget,
  deleteBudget,
};
