
const Transaction = require("../models/Transaction");
const Account = require("../models/Account");
const User = require("../models/User");

const { DEFAULT_CATEGORIES } = require("../constants/categories");
const { STATUS } = require("../constants/codes");

const escapeCsv = (value) => {
  let text = String(value ?? "");

  // Prevent spreadsheet formula injection in text fields.
  if (/^[\s]*[=+\-@]/.test(text)) {
    text = `'${text}`;
  }

  return `"${text.replace(/"/g, '""')}"`;
};

const getCurrencyDecimalPlaces = (currency) => {
  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency,
    }).resolvedOptions().maximumFractionDigits;
  } catch {
    throw new Error(`Unsupported currency: ${currency}`);
  }
};

// Convert minor units to a plain decimal string without floating-point math.
const formatMinorAmount = (amountMinor, currency) => {
  const decimalPlaces = getCurrencyDecimalPlaces(currency);
  const amount = BigInt(amountMinor);
  const divisor = 10n ** BigInt(decimalPlaces);

  const whole = amount / divisor;
  const fraction = amount % divisor;

  if (decimalPlaces === 0) {
    return whole.toString();
  }

  return `${whole}.${fraction
    .toString()
    .padStart(decimalPlaces, "0")}`;
};

const getTransactionTypeName = (type) => {
  const types = {
    0: "Expense",
    1: "Income",
    2: "Transfer",
    3: "Refund",
  };

  return types[type] || "Other";
};

const getCategoryName = (
  categoryId,
  categorySource,
  customCategories
) => {
  if (categoryId == null) {
    return "Transfer";
  }

  if (categorySource === 0) {
    return (
      DEFAULT_CATEGORIES.find(
        (category) => category.categoryId === categoryId
      )?.name || "Other"
    );
  }

  return (
    customCategories.find(
      (category) =>
        category.categoryId === categoryId &&
        category.status === 0
    )?.name || "Custom category"
  );
};

const buildTransactionFilter = (userId, filters) => {
  const query = {
    userId,
    status: STATUS.ACTIVE,
  };

  if (filters.type !== undefined) {
    query.type = Number(filters.type);
  }

  if (filters.categoryId !== undefined) {
    query.categoryId = filters.categoryId;
  }

  if (filters.categorySource !== undefined) {
    query.categorySource = Number(filters.categorySource);
  }

  if (filters.currency) {
    query.currency = filters.currency;
  }

  if (filters.startDate || filters.endDate) {
    query.date = {};

    if (filters.startDate) {
      query.date.$gte = filters.startDate;
    }

    if (filters.endDate) {
      // Include the entire selected end date.
      const end = new Date(filters.endDate);
      end.setUTCHours(23, 59, 59, 999);
      query.date.$lte = end;
    }
  }

  if (
    filters.minAmountMinor !== undefined ||
    filters.maxAmountMinor !== undefined
  ) {
    query.amountMinor = {};

    if (filters.minAmountMinor !== undefined) {
      query.amountMinor.$gte = filters.minAmountMinor;
    }

    if (filters.maxAmountMinor !== undefined) {
      query.amountMinor.$lte = filters.maxAmountMinor;
    }
  }

  if (filters.search) {
    query.note = {
      $regex: filters.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      $options: "i",
    };
  }

  if (filters.accountId !== undefined) {
    query["postings.accountId"] = filters.accountId;
  }

  return query;
};

const exportTransactionsCsv = async (userId, filters = {}) => {
  const [user, transactions] = await Promise.all([
    User.findOne({ userId })
      .select("customCategories")
      .lean(),

    Transaction.find(buildTransactionFilter(userId, filters))
      .sort({ date: -1, transactionId: -1 })
      .lean(),
  ]);

  if (!user) {
    const error = new Error("User not found.");
    error.statusCode = 404;
    throw error;
  }

  const accountIds = [
    ...new Set(
      transactions.flatMap((transaction) =>
        (transaction.postings || []).map(
          (posting) => posting.accountId
        )
      )
    ),
  ];

  const accounts = await Account.find({
    userId,
    accountId: { $in: accountIds },
  })
    .select("accountId name")
    .lean();

  const accountMap = new Map(
    accounts.map((account) => [
      account.accountId,
      account.name,
    ])
  );

  const customCategories = user.customCategories || [];

  const headers = [
    "Date",
    "Type",
    "Category",
    "Account",
    "Amount",
    "Note",
  ];

  const rows = transactions.map((transaction) => {
    const accountNames = [
      ...new Set(
        (transaction.postings || []).map(
          (posting) =>
            accountMap.get(posting.accountId) || "Unknown account"
        )
      ),
    ];

    const categoryName = getCategoryName(
      transaction.categoryId,
      transaction.categorySource,
      customCategories
    );

    const amount = formatMinorAmount(
      transaction.amountMinor,
      transaction.currency
    );

    return [
      transaction.date
        ? new Date(transaction.date).toISOString()
        : "",

      getTransactionTypeName(transaction.type),

      categoryName,

      accountNames.join(" / "),

      amount,

      transaction.note || "",
    ];
  });

  const csv = [
    headers.map(escapeCsv).join(","),
    ...rows.map((row) => row.map(escapeCsv).join(",")),
  ].join("\r\n");

  return {
    csv: `\uFEFF${csv}`,
    count: transactions.length,
  };
};

module.exports = {
  exportTransactionsCsv,
};
