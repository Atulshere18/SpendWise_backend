
require("dotenv").config();

const mongoose = require("mongoose");

const User = require("../src/models/User");
const Account = require("../src/models/Account");
const Transaction = require("../src/models/Transaction");
const Budget = require("../src/models/Budget");
const RecurringTransaction = require("../src/models/RecurringTransaction");
const SavingsGoal = require("../src/models/SavingsGoal");
const Counter = require("../src/models/Counter");

const {
  TRANSACTION_TYPE,
  CATEGORY_TYPE,
  CATEGORY_SOURCE,
  ACCOUNT_TYPE,
  ACCOUNT_CLASS,
  ACCOUNT_STATUS,
  STATUS,
  BUDGET_TYPE,
  RECURRENCE_FREQUENCY,
  RECURRING_STATUS,
} = require("../src/constants/codes");

const { DEFAULT_CATEGORIES } = require("../src/constants/categories");

// Change these names if your services use different Counter sequence names.
const SEQUENCES = {
  account: process.env.SEED_ACCOUNT_SEQUENCE || "accounts",
  transaction: process.env.SEED_TRANSACTION_SEQUENCE || "transactions",
  budget: process.env.SEED_BUDGET_SEQUENCE || "budgets",
  recurring: process.env.SEED_RECURRING_SEQUENCE || "recurringTransactions",
  goal: process.env.SEED_GOAL_SEQUENCE || "savingsGoals",
};

const INR = "INR";
const SEED_VERSION = "spendwise-demo-v1";

const toMinor = (rupees) => Math.round(rupees * 100);

const dateAt = (year, month, day) =>
  new Date(year, month, day, 12, 0, 0);

const category = (name, type) => {
  const result = DEFAULT_CATEGORIES.find(
    (item) => item.name === name && item.type === type
  );

  if (!result) {
    throw new Error(`Default category not found: ${name}`);
  }

  return result;
};

// Synchronize the counter with the highest existing ID,
// then atomically generate the next ID.
async function nextId(sequenceName, Model, field) {
  const highest = await Model.findOne({})
    .sort({ [field]: -1 })
    .select(field)
    .lean();

  await Counter.updateOne(
    { _id: sequenceName },
    {
      $max: {
        sequenceValue: highest?.[field] || 0,
      },
    },
    { upsert: true }
  );

  const counter = await Counter.findOneAndUpdate(
    { _id: sequenceName },
    { $inc: { sequenceValue: 1 } },
    {
      new: true,
      upsert: true,
      setDefaultsOnInsert: true,
    }
  );

  return counter.sequenceValue;
}

async function main() {
  const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;
  const email = (process.env.SEED_USER_EMAIL || "")
    .trim()
    .toLowerCase();

  if (!mongoUri) {
    throw new Error("MONGODB_URI is missing in .env");
  }

  if (!email) {
    throw new Error("SEED_USER_EMAIL is missing in .env");
  }

  await mongoose.connect(mongoUri);
  console.log("MongoDB connected.");

  const user = await User.findOne({ email });

  if (!user) {
    throw new Error(`User not found: ${email}`);
  }

  const markerCollection =
    mongoose.connection.collection("spendwise_seed_runs");

  const markerId = `${SEED_VERSION}:${user.userId}`;

  const alreadySeeded = await markerCollection.findOne({
    _id: markerId,
  });

  if (alreadySeeded) {
    console.log("Demo data already exists. Skipping seed.");
    return;
  }

  const now = new Date();
  const openingDate = new Date(
    now.getFullYear(),
    now.getMonth() - 7,
    1,
    12
  );

  // --------------------------------------------------
  // 1. ACCOUNTS
  // --------------------------------------------------

const accountSpecs = [
  {
    name: "Main Bank Account",
    accountType: ACCOUNT_TYPE.BANK,
    accountClass: ACCOUNT_CLASS.ASSET,
    openingBalanceMinor: 5000000,
  },
  {
    name: "Cash Wallet",
    accountType: ACCOUNT_TYPE.CASH,
    accountClass: ACCOUNT_CLASS.ASSET,
    openingBalanceMinor: 500000,
  },
  {
    name: "Savings Account",
    accountType: ACCOUNT_TYPE.SAVINGS,
    accountClass: ACCOUNT_CLASS.ASSET,
    openingBalanceMinor: 10000000,
  },
  {
    name: "Credit Card",
    accountType: ACCOUNT_TYPE.CREDIT_CARD,
    accountClass: ACCOUNT_CLASS.LIABILITY,
    openingBalanceMinor: 0,
  },
];

  const accounts = [];

  for (const item of accountSpecs) {
    const accountId = await nextId(
      SEQUENCES.account,
      Account,
      "accountId"
    );

    accounts.push({
      accountId,
      userId: user.userId,
      name: item.name,
      nameNormalized: item.name.toLowerCase(),
      accountType: item.accountType,
      currency: INR,
      openingBalanceMinor: item.openingBalanceMinor,
      openingDate,
      status: ACCOUNT_STATUS.ACTIVE,
    });
  }

  await Account.insertMany(accounts);

  const bank = accounts[0];
  const cash = accounts[1];
  const savings = accounts[2];
  const card = accounts[3];

  console.log("Accounts created.");

  // --------------------------------------------------
  // 2. TRANSACTION HELPERS
  // --------------------------------------------------

  const transactions = [];

  async function addTransaction({
    type,
    amount,
    account,
    categoryName,
    categoryType,
    date,
    note,
    originalTransactionId,
  }) {
    const amountMinor = toMinor(amount);
    const selectedCategory = category(categoryName, categoryType);

    let balanceDeltaMinor;

    if (type === TRANSACTION_TYPE.INCOME ||
        type === TRANSACTION_TYPE.REFUND) {
      balanceDeltaMinor =
        account.accountClass === ACCOUNT_CLASS.LIABILITY
          ? -amountMinor
          : amountMinor;
    } else {
      balanceDeltaMinor =
        account.accountClass === ACCOUNT_CLASS.LIABILITY
          ? amountMinor
          : -amountMinor;
    }

    const transactionId = await nextId(
      SEQUENCES.transaction,
      Transaction,
      "transactionId"
    );

    const transaction = {
      transactionId,
      userId: user.userId,
      type,
      amountMinor,
      currency: INR,
      categoryId: selectedCategory.categoryId,
      categoryType,
      categorySource: CATEGORY_SOURCE.DEFAULT,
      postings: [
        {
          accountId: account.accountId,
          accountClass: account.accountClass,
          currency: INR,
          amountMinor,
          balanceDeltaMinor,
        },
      ],
      note,
      date,
      status: STATUS.ACTIVE,
      refundedAmountMinor: 0,
    };

    if (originalTransactionId != null) {
      transaction.originalTransactionId = originalTransactionId;
    }

    transactions.push(transaction);

    return transaction;
  }

  async function addTransfer(amount, from, to, date, note) {
    const amountMinor = toMinor(amount);

    const transactionId = await nextId(
      SEQUENCES.transaction,
      Transaction,
      "transactionId"
    );

    transactions.push({
      transactionId,
      userId: user.userId,
      type: TRANSACTION_TYPE.TRANSFER,
      amountMinor,
      currency: INR,
      postings: [
        {
          accountId: from.accountId,
          accountClass: from.accountClass,
          currency: INR,
          amountMinor,
          balanceDeltaMinor: -amountMinor,
        },
        {
          accountId: to.accountId,
          accountClass: to.accountClass,
          currency: INR,
          amountMinor,
          balanceDeltaMinor: amountMinor,
        },
      ],
      note,
      date,
      status: STATUS.ACTIVE,
      refundedAmountMinor: 0,
    });
  }

  // --------------------------------------------------
  // 3. SIX MONTHS + CURRENT MONTH TRANSACTIONS
  // --------------------------------------------------

  const monthlyExpenses = [
    [4200, 1800, 2600, 1200, 900],
    [5100, 2200, 3400, 1400, 750],
    [3900, 1600, 2800, 1100, 1200],
    [4700, 2400, 3100, 1300, 850],
    [5600, 1900, 3600, 1500, 1000],
    [4400, 2100, 2900, 1250, 950],
    [4800, 1700, 3300, 1350, 1100],
  ];

  const expenseCategories = [
    "Food",
    "Travel",
    "Shopping",
    "Bills",
    "Entertainment",
  ];

  for (let offset = 6; offset >= 0; offset--) {
    const year = now.getFullYear();
    const month = now.getMonth() - offset;

    const monthDate = new Date(year, month, 1, 12);
    const y = monthDate.getFullYear();
    const m = monthDate.getMonth();

    // Salary
    await addTransaction({
      type: TRANSACTION_TYPE.INCOME,
      amount: 45000 + ((6 - offset) % 3) * 2500,
      account: bank,
      categoryName: "Salary",
      categoryType: CATEGORY_TYPE.INCOME,
      date: dateAt(y, m, 1),
      note: "Monthly salary",
    });

    // Freelance income in alternating months
    if (offset % 2 === 0) {
      await addTransaction({
        type: TRANSACTION_TYPE.INCOME,
        amount: 3500 + offset * 150,
        account: bank,
        categoryName: "Freelance",
        categoryType: CATEGORY_TYPE.INCOME,
        date: dateAt(y, m, 18),
        note: "Freelance project payment",
      });
    }

    // Expenses
    for (let i = 0; i < expenseCategories.length; i++) {
      const account =
        i === 2 ? card : i === 1 ? cash : bank;

      await addTransaction({
        type: TRANSACTION_TYPE.EXPENSE,
        amount: monthlyExpenses[6 - offset][i],
        account,
        categoryName: expenseCategories[i],
        categoryType: CATEGORY_TYPE.EXPENSE,
        date: dateAt(y, m, [4, 8, 12, 16, 22][i]),
        note: `${expenseCategories[i]} expense`,
      });
    }

    // Savings transfer
    await addTransfer(
      5000,
      bank,
      savings,
      dateAt(y, m, 25),
      "Monthly savings transfer"
    );
  }

  // --------------------------------------------------
  // 4. PARTIAL REFUND
  // --------------------------------------------------

  const originalExpense = transactions.find(
    (tx) =>
      tx.type === TRANSACTION_TYPE.EXPENSE &&
      tx.note === "Shopping expense"
  );

  if (originalExpense) {
    const refundAmountMinor = Math.min(
      toMinor(500),
      originalExpense.amountMinor
    );

    originalExpense.refundedAmountMinor = refundAmountMinor;

    const refundAccount = accounts.find(
      (account) =>
        account.accountId === originalExpense.postings[0].accountId
    );

    const refundId = await nextId(
      SEQUENCES.transaction,
      Transaction,
      "transactionId"
    );

    transactions.push({
      transactionId: refundId,
      userId: user.userId,
      type: TRANSACTION_TYPE.REFUND,
      amountMinor: refundAmountMinor,
      currency: INR,
      categoryId: originalExpense.categoryId,
      categoryType: CATEGORY_TYPE.EXPENSE,
      categorySource: CATEGORY_SOURCE.DEFAULT,
      postings: [
        {
          accountId: refundAccount.accountId,
          accountClass: refundAccount.accountClass,
          currency: INR,
          amountMinor: refundAmountMinor,
          balanceDeltaMinor: refundAccount.accountClass ===
            ACCOUNT_CLASS.LIABILITY
              ? -refundAmountMinor
              : refundAmountMinor,
        },
      ],
      note: "Partial shopping refund",
      date: new Date(
        originalExpense.date.getTime() + 3 * 86400000
      ),
      originalTransactionId: originalExpense.transactionId,
      status: STATUS.ACTIVE,
      refundedAmountMinor: 0,
    });
  }

  await Transaction.insertMany(transactions);

  console.log(`${transactions.length} transactions created.`);

  // --------------------------------------------------
  // 5. BUDGETS
  // --------------------------------------------------

  const budgetSpecs = [
    {
      budgetType: BUDGET_TYPE.OVERALL,
      amountMinor: toMinor(30000),
    },
    ...[
      ["Food", 8000],
      ["Travel", 5000],
      ["Shopping", 6000],
      ["Bills", 4500],
      ["Entertainment", 2500],
    ].map(([name, amount]) => ({
      budgetType: BUDGET_TYPE.CATEGORY,
      categoryId: category(name, CATEGORY_TYPE.EXPENSE).categoryId,
      categorySource: CATEGORY_SOURCE.DEFAULT,
      amountMinor: toMinor(amount),
    })),
  ];

  const budgets = [];

  for (const spec of budgetSpecs) {
    budgets.push({
      budgetId: await nextId(
        SEQUENCES.budget,
        Budget,
        "budgetId"
      ),
      userId: user.userId,
      ...spec,
      currency: INR,
      periodYear: now.getFullYear(),
      periodMonth: now.getMonth() + 1,
      status: STATUS.ACTIVE,
    });
  }

  await Budget.insertMany(budgets);

  // --------------------------------------------------
  // 6. RECURRING TRANSACTIONS
  // --------------------------------------------------

  const recurringSpecs = [
    {
      transactionType: TRANSACTION_TYPE.EXPENSE,
      amountMinor: toMinor(1200),
      accountId: bank.accountId,
      categoryId: category(
        "Subscription",
        CATEGORY_TYPE.EXPENSE
      ).categoryId,
      categorySource: CATEGORY_SOURCE.DEFAULT,
      note: "Monthly subscriptions",
      frequency: RECURRENCE_FREQUENCY.MONTHLY,
      interval: 1,
      dayOfMonth: 5,
    },
    {
      transactionType: TRANSACTION_TYPE.EXPENSE,
      amountMinor: toMinor(1800),
      accountId: bank.accountId,
      categoryId: category(
        "Bills",
        CATEGORY_TYPE.EXPENSE
      ).categoryId,
      categorySource: CATEGORY_SOURCE.DEFAULT,
      note: "Monthly internet and utilities",
      frequency: RECURRENCE_FREQUENCY.MONTHLY,
      interval: 1,
      dayOfMonth: 10,
    },
    {
      transactionType: TRANSACTION_TYPE.INCOME,
      amountMinor: toMinor(2500),
      accountId: bank.accountId,
      categoryId: category(
        "Freelance",
        CATEGORY_TYPE.INCOME
      ).categoryId,
      categorySource: CATEGORY_SOURCE.DEFAULT,
      note: "Weekly consulting income",
      frequency: RECURRENCE_FREQUENCY.WEEKLY,
      interval: 1,
      dayOfWeek: now.getDay(),
    },
  ];

  const recurringTransactions = [];

  for (const spec of recurringSpecs) {
    recurringTransactions.push({
      recurringTransactionId: await nextId(
        SEQUENCES.recurring,
        RecurringTransaction,
        "recurringTransactionId"
      ),
      userId: user.userId,
      ...spec,
      currency: INR,
      startDate: dateAt(
        now.getFullYear(),
        now.getMonth() - 5,
        1
      ),
      endDate: null,
      nextRunAt: spec.frequency === RECURRENCE_FREQUENCY.MONTHLY
        ? dateAt(
            now.getFullYear(),
            now.getMonth() + 1,
            spec.dayOfMonth
          )
        : new Date(now.getTime() + 7 * 86400000),
      lastRunAt: null,
      timezone: user.timezone || "Asia/Kolkata",
      dayOfMonth: spec.dayOfMonth ?? null,
      dayOfWeek: spec.dayOfWeek ?? null,
      status: RECURRING_STATUS.ACTIVE,
      generatedCount: 0,
    });
  }

  await RecurringTransaction.insertMany(recurringTransactions);

  // --------------------------------------------------
  // 7. SAVINGS GOALS
  // --------------------------------------------------

  const goalSpecs = [
    {
      name: "Emergency Fund",
      description: "Build an emergency reserve",
      targetAmountMinor: toMinor(150000),
      currentAmountMinor: toMinor(62000),
      targetDate: dateAt(
        now.getFullYear() + 1,
        now.getMonth(),
        1
      ),
    },
    {
      name: "New Laptop",
      description: "Save for a new laptop",
      targetAmountMinor: toMinor(85000),
      currentAmountMinor: toMinor(28000),
      targetDate: dateAt(
        now.getFullYear(),
        now.getMonth() + 8,
        1
      ),
    },
    {
      name: "Vacation",
      description: "Holiday savings",
      targetAmountMinor: toMinor(40000),
      currentAmountMinor: toMinor(12500),
      targetDate: dateAt(
        now.getFullYear(),
        now.getMonth() + 5,
        1
      ),
    },
  ];

  const goals = [];

  for (const spec of goalSpecs) {
    goals.push({
      goalId: await nextId(
        SEQUENCES.goal,
        SavingsGoal,
        "goalId"
      ),
      userId: user.userId,
      ...spec,
      currency: INR,
      status: 0,
    });
  }

  await SavingsGoal.insertMany(goals);

  // --------------------------------------------------
  // 8. SEED COMPLETION MARKER
  // --------------------------------------------------

  await markerCollection.insertOne({
    _id: markerId,
    userId: user.userId,
    email: user.email,
    version: SEED_VERSION,
    createdAt: new Date(),
  });

  console.log("\nSpendWise demo data created successfully!");
  console.table({
    Accounts: accounts.length,
    Transactions: transactions.length,
    Budgets: budgets.length,
    RecurringSchedules: recurringTransactions.length,
    SavingsGoals: goals.length,
  });
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
