require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../src/config/db");

const User = require("../src/models/User");
const Account = require("../src/models/Account");
const Transaction = require("../src/models/Transaction");
const Budget = require("../src/models/Budget");
const RecurringTransaction = require("../src/models/RecurringTransaction");
const SavingsGoal = require("../src/models/SavingsGoal");
const SavingsGoalAllocation = require("../src/models/SavingsGoalAllocation");

const accountService = require("../src/services/accountService");
const transactionService = require("../src/services/transactionService");
const budgetService = require("../src/services/budgetService");
const recurringTransactionService = require("../src/services/recurringTransactionService");
const savingsGoalService = require("../src/services/savingsGoalService");

const {
  ACCOUNT_TYPE,
  TRANSACTION_TYPE,
  BUDGET_TYPE,
  RECURRENCE_FREQUENCY,
} = require("../src/constants/codes");

const daysAgo = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

const seedDemoData = async () => {
  if (process.env.SEED_DEMO_DATA !== "true") {
    throw new Error(
      "Demo seed blocked. Set SEED_DEMO_DATA=true to explicitly enable it."
    );
  }

  const email = process.env.DEMO_USER_EMAIL?.trim().toLowerCase();

  if (!email) {
    throw new Error(
      "Set DEMO_USER_EMAIL to an existing, dedicated demo user's email."
    );
  }

  await connectDB();

  const user = await User.findOne({ email }).select("userId name email").lean();

  if (!user) {
    throw new Error(
      `No SpendWise user exists for ${email}. Register a dedicated demo user in the app first.`
    );
  }

  const counts = await Promise.all([
    Account.countDocuments({ userId: user.userId }),
    Transaction.countDocuments({ userId: user.userId }),
    Budget.countDocuments({ userId: user.userId }),
    RecurringTransaction.countDocuments({ userId: user.userId }),
    SavingsGoal.countDocuments({ userId: user.userId }),
    SavingsGoalAllocation.countDocuments({ userId: user.userId }),
  ]);

  const existing = {
    accounts: counts[0],
    transactions: counts[1],
    budgets: counts[2],
    recurringTransactions: counts[3],
    savingsGoals: counts[4],
    savingsGoalAllocations: counts[5],
  };

  const existingCollections = Object.entries(existing)
    .filter(([, count]) => count > 0)
    .map(([name, count]) => `${name}=${count}`);

  if (existingCollections.length > 0) {
    throw new Error(
      [
        "Refusing to mix demo records with existing finance data.",
        `User: ${email} (userId ${user.userId})`,
        `Existing records: ${existingCollections.join(", ")}.`,
        "Use a separate, dedicated demo account with empty finance collections.",
      ].join(" ")
    );
  }

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  console.log(`Seeding isolated demo data for ${email} (userId ${user.userId})...`);

  const bank = await accountService.createAccount(user.userId, {
    name: "Primary Bank",
    accountType: ACCOUNT_TYPE.BANK,
    currency: "INR",
    openingBalanceMinor: 3000000,
    openingDate: daysAgo(30),
  });

  const wallet = await accountService.createAccount(user.userId, {
    name: "Daily Wallet",
    accountType: ACCOUNT_TYPE.WALLET,
    currency: "INR",
    openingBalanceMinor: 150000,
    openingDate: daysAgo(20),
  });

  const transactions = [
    {
      type: TRANSACTION_TYPE.INCOME,
      amountMinor: 7500000,
      accountId: bank.accountId,
      categoryId: 101,
      categorySource: 0,
      note: "Demo · Monthly salary",
      date: daysAgo(5),
    },
    {
      type: TRANSACTION_TYPE.EXPENSE,
      amountMinor: 125000,
      accountId: bank.accountId,
      categoryId: 1,
      categorySource: 0,
      note: "Demo · Grocery shopping",
      date: daysAgo(4),
    },
    {
      type: TRANSACTION_TYPE.EXPENSE,
      amountMinor: 65000,
      accountId: wallet.accountId,
      categoryId: 2,
      categorySource: 0,
      note: "Demo · Local travel",
      date: daysAgo(3),
    },
    {
      type: TRANSACTION_TYPE.EXPENSE,
      amountMinor: 245000,
      accountId: bank.accountId,
      categoryId: 3,
      categorySource: 0,
      note: "Demo · Household purchase",
      date: daysAgo(2),
    },
    {
      type: TRANSACTION_TYPE.EXPENSE,
      amountMinor: 185000,
      accountId: bank.accountId,
      categoryId: 4,
      categorySource: 0,
      note: "Demo · Electricity and internet",
      date: daysAgo(1),
    },
  ];

  for (const item of transactions) {
    const { type, ...data } = item;

    await transactionService.createTransaction(user.userId, {
      ...data,
      type,
      currency: "INR",
    });
  }

  await budgetService.createBudget(user.userId, {
    budgetType: BUDGET_TYPE.OVERALL,
    currency: "INR",
    amountMinor: 4500000,
    periodYear: year,
    periodMonth: month,
  });

  await budgetService.createBudget(user.userId, {
    budgetType: BUDGET_TYPE.CATEGORY,
    categoryId: 1,
    categorySource: 0,
    currency: "INR",
    amountMinor: 1000000,
    periodYear: year,
    periodMonth: month,
  });

  const laptopGoal = await savingsGoalService.createSavingsGoal(user.userId, {
    name: "New laptop",
    description: "Demo savings target for a new laptop",
    currency: "INR",
    targetAmountMinor: 8500000,
    targetDate: new Date(year, month + 1, 1),
  });

  await savingsGoalService.contributeToSavingsGoal(
    user.userId,
    laptopGoal.goalId,
    {
      accountId: bank.accountId,
      amountMinor: 1800000,
      note: "Demo · Initial laptop savings",
      date: daysAgo(2),
    }
  );

  await savingsGoalService.createSavingsGoal(user.userId, {
    name: "Weekend getaway",
    description: "Demo savings target for a short trip",
    currency: "INR",
    targetAmountMinor: 3000000,
    targetDate: new Date(year, month + 2, 1),
  });

  const recurringStart = new Date(today);
  recurringStart.setDate(Math.max(1, today.getDate() - 1));

  await recurringTransactionService.createRecurringTransaction(user.userId, {
    transactionType: TRANSACTION_TYPE.EXPENSE,
    amountMinor: 49900,
    currency: "INR",
    accountId: bank.accountId,
    categoryId: 9,
    categorySource: 0,
    note: "Demo · Monthly streaming subscription",
    frequency: RECURRENCE_FREQUENCY.MONTHLY,
    interval: 1,
    startDate: recurringStart,
    endDate: null,
    timezone: "Asia/Kolkata",
    dayOfMonth: 15,
  });

  console.log("Demo data created successfully.");
  console.log({
    userId: user.userId,
    accounts: 2,
    transactions: transactions.length,
    budgets: 2,
    savingsGoals: 2,
    savingsGoalContributions: 1,
    recurringTransactions: 1,
    note: "All amounts are INR minor units; goal allocations do not affect account balances.",
  });
};

seedDemoData()
  .catch((error) => {
    console.error("[Demo Seed] Failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => {});
  });