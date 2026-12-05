
const Transaction = require("../models/Transaction");
const User = require("../models/User");

const { DEFAULT_CATEGORIES } = require("../constants/categories");
const {
  TRANSACTION_TYPE,
  STATUS,
} = require("../constants/codes");

const DEFAULT_TIMEZONE = "Asia/Kolkata";

const getZonedParts = (date, timezone) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const result = {};

  for (const part of parts) {
    if (part.type !== "literal") {
      result[part.type] = Number(part.value);
    }
  }

  return result;
};

const zonedDateTimeToUtc = (
  year,
  month,
  day,
  timezone
) => {
  const targetUtc = Date.UTC(year, month - 1, day);
  let result = new Date(targetUtc);

  for (let i = 0; i < 3; i += 1) {
    const parts = getZonedParts(result, timezone);

    const representedUtc = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day
    );

    const difference = targetUtc - representedUtc;

    if (difference === 0) {
      break;
    }

    result = new Date(result.getTime() + difference);
  }

  return result;
};

const addCalendarDays = (year, month, day, amount) => {
  const date = new Date(Date.UTC(year, month - 1, day + amount));

  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  };
};

const getMonthStart = (year, month, offset = 0) => {
  const date = new Date(Date.UTC(year, month - 1 + offset, 1));

  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: 1,
  };
};

const getDateRange = (period, timezone, customStart, customEnd) => {
  if (customStart && customEnd) {
    const start = getZonedParts(customStart, timezone);
    const end = getZonedParts(customEnd, timezone);

    const endExclusive = addCalendarDays(
      end.year,
      end.month,
      end.day,
      1
    );

    return {
      startDate: zonedDateTimeToUtc(
        start.year,
        start.month,
        start.day,
        timezone
      ),
      endDate: zonedDateTimeToUtc(
        endExclusive.year,
        endExclusive.month,
        endExclusive.day,
        timezone
      ),
    };
  }

  const now = new Date();
  const today = getZonedParts(now, timezone);

  let startParts;
  let endParts;

  switch (period) {
    case "week": {
      const weekday = new Date(
        Date.UTC(today.year, today.month - 1, today.day)
      ).getUTCDay();

      const daysSinceMonday = (weekday + 6) % 7;

      startParts = addCalendarDays(
        today.year,
        today.month,
        today.day,
        -daysSinceMonday
      );

      endParts = addCalendarDays(
        today.year,
        today.month,
        today.day,
        1
      );

      break;
    }

    case "3months": {
      startParts = getMonthStart(
        today.year,
        today.month,
        -2
      );

      endParts = getMonthStart(
        today.year,
        today.month,
        1
      );

      break;
    }

    case "year": {
      startParts = {
        year: today.year,
        month: 1,
        day: 1,
      };

      endParts = {
        year: today.year + 1,
        month: 1,
        day: 1,
      };

      break;
    }

    case "month":
    default: {
      startParts = {
        year: today.year,
        month: today.month,
        day: 1,
      };

      endParts = getMonthStart(
        today.year,
        today.month,
        1
      );

      break;
    }
  }

  return {
    startDate: zonedDateTimeToUtc(
      startParts.year,
      startParts.month,
      startParts.day,
      timezone
    ),

    endDate: zonedDateTimeToUtc(
      endParts.year,
      endParts.month,
      endParts.day,
      timezone
    ),
  };
};

const getCategoryName = (
  categoryId,
  categorySource,
  userCategories
) => {
  if (categorySource === 0) {
    return (
      DEFAULT_CATEGORIES.find(
        (category) => category.categoryId === categoryId
      )?.name || "Other"
    );
  }

  return (
    userCategories.find(
      (category) =>
        category.categoryId === categoryId &&
        category.status === 0
    )?.name || "Custom category"
  );
};

const getTrendFormat = (period) =>
  period === "3months" || period === "year"
    ? "%Y-%m"
    : "%Y-%m-%d";

const getAnalytics = async (userId, filters = {}) => {
  const user = await User.findOne({ userId })
    .select("baseCurrency timezone customCategories")
    .lean();

  if (!user) {
    const error = new Error("User not found.");
    error.statusCode = 404;
    throw error;
  }

  const currency = filters.currency || user.baseCurrency || "INR";
  const timezone = user.timezone || DEFAULT_TIMEZONE;

  const { startDate, endDate } = getDateRange(
    filters.period || "month",
    timezone,
    filters.startDate,
    filters.endDate
  );

  const match = {
    userId,
    status: STATUS.ACTIVE,
    currency,
    date: {
      $gte: startDate,
      $lt: endDate,
    },
    type: {
      $in: [
        TRANSACTION_TYPE.EXPENSE,
        TRANSACTION_TYPE.INCOME,
        TRANSACTION_TYPE.REFUND,
      ],
    },
  };

  const [summaryResult, categoryResult, trendResult] =
    await Promise.all([
      Transaction.aggregate([
        { $match: match },
        {
          $group: {
            _id: null,

            totalIncomeMinor: {
              $sum: {
                $cond: [
                  { $eq: ["$type", TRANSACTION_TYPE.INCOME] },
                  "$amountMinor",
                  0,
                ],
              },
            },

            totalExpensesMinor: {
              $sum: {
                $cond: [
                  { $eq: ["$type", TRANSACTION_TYPE.EXPENSE] },
                  "$amountMinor",
                  0,
                ],
              },
            },

            totalRefundsMinor: {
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
      ]),

      Transaction.aggregate([
        {
          $match: {
            ...match,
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
          },
        },
        {
          $project: {
            _id: 0,
            categoryId: "$_id.categoryId",
            categorySource: "$_id.categorySource",
            expensesMinor: 1,
            refundsMinor: 1,
            netExpensesMinor: {
              $subtract: ["$expensesMinor", "$refundsMinor"],
            },
          },
        },
        { $sort: { netExpensesMinor: -1 } },
      ]),

      Transaction.aggregate([
        { $match: match },
        {
          $group: {
            _id: {
              $dateToString: {
                format: getTrendFormat(filters.period || "month"),
                date: "$date",
                timezone,
              },
            },

            incomeMinor: {
              $sum: {
                $cond: [
                  { $eq: ["$type", TRANSACTION_TYPE.INCOME] },
                  "$amountMinor",
                  0,
                ],
              },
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
          },
        },
        {
          $project: {
            _id: 0,
            date: "$_id",
            incomeMinor: 1,
            expensesMinor: 1,
            refundsMinor: 1,
            netExpensesMinor: {
              $subtract: ["$expensesMinor", "$refundsMinor"],
            },
          },
        },
        { $sort: { date: 1 } },
      ]),
    ]);

  const summary = summaryResult[0] || {
    totalIncomeMinor: 0,
    totalExpensesMinor: 0,
    totalRefundsMinor: 0,
    transactionCount: 0,
  };

  const totalIncomeMinor = summary.totalIncomeMinor;
  const totalExpensesMinor = summary.totalExpensesMinor;
  const totalRefundsMinor = summary.totalRefundsMinor;

  const netExpensesMinor =
    totalExpensesMinor - totalRefundsMinor;

  const netSavingsMinor =
    totalIncomeMinor - netExpensesMinor;

  const savingsRate =
    totalIncomeMinor > 0
      ? Number(
          ((netSavingsMinor / totalIncomeMinor) * 100).toFixed(2)
        )
      : 0;

  const userCategories = user.customCategories || [];

  const categories = categoryResult.map((item) => ({
    categoryId: item.categoryId,
    categorySource: item.categorySource,
    categoryName: getCategoryName(
      item.categoryId,
      item.categorySource,
      userCategories
    ),
    expensesMinor: item.expensesMinor,
    refundsMinor: item.refundsMinor,
    netExpensesMinor: item.netExpensesMinor,
  }));

  return {
    period: filters.period || "month",
    currency,
    timezone,

    dateRange: {
      startDate,
      endDate,
    },

    summary: {
      totalIncomeMinor,
      totalExpensesMinor,
      totalRefundsMinor,
      netExpensesMinor,
      netSavingsMinor,
      savingsRate,
      transactionCount: summary.transactionCount,
    },

    incomeVsExpense: {
      incomeMinor: totalIncomeMinor,
      expenseMinor: netExpensesMinor,
      netSavingsMinor,
    },

    categoryBreakdown: categories,

    spendingTrends: trendResult,
  };
};

module.exports = {
  getAnalytics,
};
