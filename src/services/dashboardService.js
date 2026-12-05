
const User = require("../models/User");
const Transaction = require("../models/Transaction");

const balanceService = require("./balanceService");

const { DEFAULT_CATEGORIES } = require("../constants/categories");

const {
  TRANSACTION_TYPE,
  CATEGORY_SOURCE,
  STATUS,
} = require("../constants/codes");

const createError = (status, message) => {
  const error = new Error(message);
  error.status = status;
  return error;
};

const isSafePositiveInteger = (value) =>
  Number.isSafeInteger(value) && value > 0;

const getDateParts = (date, timeZone) => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const values = {};

  for (const part of parts) {
    if (part.type !== "literal") {
      values[part.type] = Number(part.value);
    }
  }

  return values;
};

// Converts a wall-clock date/time in a timezone into a UTC Date.
const zonedTimeToUtc = (
  year,
  month,
  day,
  timeZone
) => {
  const targetUtc = Date.UTC(year, month - 1, day);

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(targetUtc));

  const values = {};

  for (const part of parts) {
    if (part.type !== "literal") {
      values[part.type] = Number(part.value);
    }
  }

  const representedUtc = Date.UTC(
    values.year,
    values.month - 1,
    values.day,
    values.hour,
    values.minute,
    values.second
  );

  const offset = representedUtc - targetUtc;

  return new Date(targetUtc - offset);
};

const getMonthRange = (now, timeZone) => {
  const { year, month } = getDateParts(now, timeZone);

  const start = zonedTimeToUtc(
    year,
    month,
    1,
    timeZone
  );

  const nextMonthDate = new Date(
    Date.UTC(year, month, 1)
  );

  const nextYear = nextMonthDate.getUTCFullYear();
  const nextMonth = nextMonthDate.getUTCMonth() + 1;

  const end = zonedTimeToUtc(
    nextYear,
    nextMonth,
    1,
    timeZone
  );

  const sixMonthStartDate = new Date(
    Date.UTC(year, month - 6, 1)
  );

  const sixMonthStart = zonedTimeToUtc(
    sixMonthStartDate.getUTCFullYear(),
    sixMonthStartDate.getUTCMonth() + 1,
    1,
    timeZone
  );

  const monthKeys = [];

  for (let i = 5; i >= 0; i -= 1) {
    const date = new Date(
      Date.UTC(year, month - 1 - i, 1)
    );

    monthKeys.push(
      `${date.getUTCFullYear()}-${String(
        date.getUTCMonth() + 1
      ).padStart(2, "0")}`
    );
  }

  return {
    start,
    end,
    sixMonthStart,
    monthKeys,
  };
};

const assertSafeTotal = (value, label) => {
  if (!Number.isSafeInteger(value)) {
    throw createError(
      500,
      `${label} exceeds the supported safe integer range.`
    );
  }

  return value;
};

const getDashboard = async (userId) => {
  if (!isSafePositiveInteger(userId)) {
    throw createError(401, "Invalid authenticated user.");
  }

  const user = await User.findOne({ userId })
    .select("name baseCurrency timezone customCategories")
    .lean();

  if (!user) {
    throw createError(404, "User not found.");
  }

  const timeZone = user.timezone || "Asia/Kolkata";

  // Validate the saved timezone before using it in date operations.
  try {
    new Intl.DateTimeFormat("en-US", {
      timeZone,
    });
  } catch {
    throw createError(400, "User timezone is invalid.");
  }

  const now = new Date();

  const {
    start,
    end,
    sixMonthStart,
    monthKeys,
  } = getMonthRange(now, timeZone);

  const transactionMatch = {
    userId,
    status: STATUS.ACTIVE,
    date: {
      $gte: sixMonthStart,
      $lt: end,
    },
    type: {
      $in: [
        TRANSACTION_TYPE.EXPENSE,
        TRANSACTION_TYPE.INCOME,
        TRANSACTION_TYPE.REFUND,
      ],
    },
  };

  const [
    balances,
    monthlyTransactions,
    monthlyCategories,
    recentTransactions,
  ] = await Promise.all([
    balanceService.getAccountBalances(userId),

    Transaction.aggregate([
      {
        $match: transactionMatch,
      },
      {
        $group: {
          _id: {
            currency: "$currency",
            type: "$type",
            month: {
              $dateToString: {
                format: "%Y-%m",
                date: "$date",
                timezone: timeZone,
              },
            },
          },
          totalMinor: {
            $sum: "$amountMinor",
          },
          count: {
            $sum: 1,
          },
        },
      },
      {
        $sort: {
          "_id.month": 1,
        },
      },
    ]),

    Transaction.aggregate([
      {
        $match: {
          userId,
          status: STATUS.ACTIVE,
          date: {
            $gte: start,
            $lt: end,
          },
          type: {
            $in: [
              TRANSACTION_TYPE.EXPENSE,
              TRANSACTION_TYPE.REFUND,
            ],
          },
        },
      },
      {
        $group: {
          _id: {
            currency: "$currency",
            categoryId: "$categoryId",
            categorySource: "$categorySource",
            type: "$type",
          },
          totalMinor: {
            $sum: "$amountMinor",
          },
          count: {
            $sum: 1,
          },
        },
      },
    ]),

    Transaction.find({
      userId,
      status: STATUS.ACTIVE,
    })
      .sort({
        date: -1,
        transactionId: -1,
      })
      .limit(8)
      .lean(),
  ]);

  const currencies = new Set([
    user.baseCurrency || "INR",
    ...balances.summary.byCurrency.map(
      (item) => item.currency
    ),
    ...monthlyTransactions.map(
      (item) => item._id.currency
    ),
  ]);

  const metricsByCurrency = new Map();

  for (const currency of currencies) {
    metricsByCurrency.set(currency, {
      currency,
      totalIncomeMinor: 0,
      totalExpensesMinor: 0,
      totalRefundsMinor: 0,
      netExpensesMinor: 0,
      netSavingsMinor: 0,
      transactionCount: 0,
    });
  }

  const trendMap = new Map();

  for (const currency of currencies) {
    trendMap.set(
      currency,
      new Map(
        monthKeys.map((month) => [
          month,
          {
            month,
            incomeMinor: 0,
            expensesMinor: 0,
            refundsMinor: 0,
            netExpensesMinor: 0,
            netSavingsMinor: 0,
          },
        ])
      )
    );
  }

  for (const item of monthlyTransactions) {
    const {
      currency,
      type,
      month,
    } = item._id;

    const amount = item.totalMinor;

    assertSafeTotal(
      amount,
      "Monthly transaction total"
    );

    const metrics = metricsByCurrency.get(currency);
    const trend = trendMap.get(currency)?.get(month);

    if (!metrics || !trend) continue;

    if (type === TRANSACTION_TYPE.INCOME) {
      metrics.totalIncomeMinor += amount;
      trend.incomeMinor += amount;
    }

    if (type === TRANSACTION_TYPE.EXPENSE) {
      metrics.totalExpensesMinor += amount;
      trend.expensesMinor += amount;
    }

    if (type === TRANSACTION_TYPE.REFUND) {
      metrics.totalRefundsMinor += amount;
      trend.refundsMinor += amount;
    }

    if (month === getMonthKey(start)) {
      metrics.transactionCount += item.count;
    }
  }

  for (const metrics of metricsByCurrency.values()) {
    metrics.netExpensesMinor =
      metrics.totalExpensesMinor -
      metrics.totalRefundsMinor;

    metrics.netSavingsMinor =
      metrics.totalIncomeMinor -
      metrics.netExpensesMinor;

    for (const value of Object.values(metrics)) {
      if (typeof value === "number") {
        assertSafeTotal(value, "Dashboard metric");
      }
    }
  }

  for (const [currency, months] of trendMap) {
    for (const month of months.values()) {
      month.netExpensesMinor =
        month.expensesMinor - month.refundsMinor;

      month.netSavingsMinor =
        month.incomeMinor - month.netExpensesMinor;

      for (const value of Object.values(month)) {
        if (typeof value === "number") {
          assertSafeTotal(value, "Dashboard chart total");
        }
      }
    }
  }

  const categoryNames = new Map();

  for (const category of DEFAULT_CATEGORIES) {
    categoryNames.set(
      `${CATEGORY_SOURCE.DEFAULT}:${category.categoryId}`,
      category.name
    );
  }

  for (const category of user.customCategories || []) {
    categoryNames.set(
      `${CATEGORY_SOURCE.CUSTOM}:${category.categoryId}`,
      category.name
    );
  }

  const categoryMap = new Map();

  for (const item of monthlyCategories) {
    const {
      currency,
      categoryId,
      categorySource,
      type,
    } = item._id;

    const key = `${currency}:${categorySource}:${categoryId}`;

    if (!categoryMap.has(key)) {
      categoryMap.set(key, {
        currency,
        categoryId,
        categorySource,
        categoryName:
          categoryNames.get(
            `${categorySource}:${categoryId}`
          ) || "Unknown category",
        expenseMinor: 0,
        refundMinor: 0,
        netExpenseMinor: 0,
      });
    }

    const category = categoryMap.get(key);

    if (type === TRANSACTION_TYPE.EXPENSE) {
      category.expenseMinor += item.totalMinor;
    }

    if (type === TRANSACTION_TYPE.REFUND) {
      category.refundMinor += item.totalMinor;
    }
  }

  const expenseByCategory = Array.from(
    categoryMap.values()
  ).map((category) => ({
    ...category,
    netExpenseMinor:
      category.expenseMinor - category.refundMinor,
  }));

  const accountNames = new Map(
    balances.accounts.map((account) => [
      account.accountId,
      account.name,
    ])
  );

  const recent = recentTransactions.map((transaction) => {
    const categoryName =
      transaction.categoryId == null
        ? null
        : categoryNames.get(
            `${transaction.categorySource}:${transaction.categoryId}`
          ) || "Unknown category";

    return {
      transactionId: transaction.transactionId,
      type: transaction.type,
      amountMinor: transaction.amountMinor,
      currency: transaction.currency,
      categoryId: transaction.categoryId ?? null,
      categorySource: transaction.categorySource ?? null,
      categoryName,
      note: transaction.note,
      date: transaction.date,
      accounts: transaction.postings.map((posting) => ({
        accountId: posting.accountId,
        accountName:
          accountNames.get(posting.accountId) || "Account",
        currency: posting.currency,
        amountMinor: posting.amountMinor,
        balanceDeltaMinor: posting.balanceDeltaMinor,
      })),
    };
  });

  return {
    user: {
      name: user.name,
      baseCurrency: user.baseCurrency || "INR",
      timezone: timeZone,
    },

    period: {
      start,
      end,
      label: "current_month",
    },

    balances: balances.summary,

    monthlySummary: Array.from(
      metricsByCurrency.values()
    ),

    monthlyTrend: Array.from(
      trendMap,
      ([currency, months]) => ({
        currency,
        months: Array.from(months.values()),
      })
    ),

    expenseByCategory,

    recentTransactions: recent,

    budget: {
      available: false,
      message: "Budget data will be added with the Budget module.",
    },
  };
};

const getMonthKey = (date) => {
  const year = date.getUTCFullYear();
  const month = String(
    date.getUTCMonth() + 1
  ).padStart(2, "0");

  return `${year}-${month}`;
};

module.exports = {
  getDashboard,
};
