
const Account = require("../models/Account");
const Transaction = require("../models/Transaction");

const {
  ACCOUNT_STATUS,
  ACCOUNT_CLASS,
  STATUS,
} = require("../constants/codes");

const createError = (status, message) => {
  const error = new Error(message);
  error.status = status;
  return error;
};

const isSafePositiveInteger = (value) =>
  Number.isSafeInteger(value) && value > 0;

const getAccountBalances = async (userId) => {
  if (!isSafePositiveInteger(userId)) {
    throw createError(401, "Invalid authenticated user.");
  }

  // Fetch only this user's active accounts.
  const accounts = await Account.find({
    userId,
    status: ACCOUNT_STATUS.ACTIVE,
  })
    .select(
      "accountId name accountType accountClass currency openingBalanceMinor openingDate"
    )
    .sort({ accountId: 1 })
    .lean();

  // Sum active transaction posting deltas for each account.
  const postingTotals = await Transaction.aggregate([
    {
      $match: {
        userId,
        status: STATUS.ACTIVE,
      },
    },
    {
      $unwind: "$postings",
    },
    {
      $group: {
        _id: "$postings.accountId",
        totalDeltaMinor: {
          $sum: "$postings.balanceDeltaMinor",
        },
      },
    },
  ]);

  const deltaByAccountId = new Map(
    postingTotals.map((item) => [
      item._id,
      item.totalDeltaMinor,
    ])
  );

  const currencyTotals = new Map();

  const accountBalances = accounts.map((account) => {
    const transactionDeltaMinor =
      deltaByAccountId.get(account.accountId) || 0;

    const balanceMinor =
      account.openingBalanceMinor + transactionDeltaMinor;

    if (!Number.isSafeInteger(balanceMinor)) {
      throw createError(
        500,
        `Calculated balance is outside the safe integer range for account ${account.accountId}.`
      );
    }

    if (!currencyTotals.has(account.currency)) {
      currencyTotals.set(account.currency, {
        currency: account.currency,
        totalAssetsMinor: 0,
        totalLiabilitiesMinor: 0,
        netWorthMinor: 0,
      });
    }

    const totals = currencyTotals.get(account.currency);

    if (account.accountClass === ACCOUNT_CLASS.ASSET) {
      totals.totalAssetsMinor += balanceMinor;
    } else if (account.accountClass === ACCOUNT_CLASS.LIABILITY) {
      totals.totalLiabilitiesMinor += balanceMinor;
    }

    return {
      ...account,
      transactionDeltaMinor,
      balanceMinor,
    };
  });

  const byCurrency = Array.from(currencyTotals.values()).map(
    (totals) => {
      totals.netWorthMinor =
        totals.totalAssetsMinor - totals.totalLiabilitiesMinor;

      if (
        !Number.isSafeInteger(totals.totalAssetsMinor) ||
        !Number.isSafeInteger(totals.totalLiabilitiesMinor) ||
        !Number.isSafeInteger(totals.netWorthMinor)
      ) {
        throw createError(
          500,
          "Calculated currency totals exceed the safe integer range."
        );
      }

      return totals;
    }
  );

  return {
    accounts: accountBalances,
    summary: {
      byCurrency,
    },
  };
};

const getAccountBalance = async (userId, accountId) => {
  if (!isSafePositiveInteger(userId)) {
    throw createError(401, "Invalid authenticated user.");
  }

  if (!isSafePositiveInteger(accountId)) {
    throw createError(400, "Invalid account ID.");
  }

  const result = await getAccountBalances(userId);

  const account = result.accounts.find(
    (item) => item.accountId === accountId
  );

  if (!account) {
    throw createError(404, "Account not found.");
  }

  return account;
};

module.exports = {
  getAccountBalances,
  getAccountBalance,
};
