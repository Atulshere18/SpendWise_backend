
const mongoose = require("mongoose");

const Account = require("../models/Account");
const { getNextSequence } = require("./counterService");
const { ACCOUNT_STATUS } = require("../constants/codes");

const createError = (status, message) => {
  const error = new Error(message);
  error.status = status;
  return error;
};

const normalizeName = (name) =>
  name.trim().normalize("NFKC").toLowerCase();

// POST /api/v1/accounts
const createAccount = async (userId, accountData) => {
  const session = await mongoose.startSession();

  try {
    let createdAccount;

    await session.withTransaction(async () => {
      const accountId = await getNextSequence("accounts", session);

      const accounts = await Account.create(
        [
          {
            accountId,
            userId,
            name: accountData.name.trim(),
            nameNormalized: normalizeName(accountData.name),
            accountType: accountData.accountType,
            currency: accountData.currency,
            openingBalanceMinor: accountData.openingBalanceMinor,
            openingDate: accountData.openingDate,
            status: ACCOUNT_STATUS.ACTIVE,
          },
        ],
        { session }
      );

      createdAccount = accounts[0];
    });

    return createdAccount;
  } catch (error) {
    if (error.code === 11000) {
      throw createError(
        409,
        "An active account with this name already exists."
      );
    }

    throw error;
  } finally {
    await session.endSession();
  }
};

// GET /api/v1/accounts
const listAccounts = async (userId, filters = {}) => {
  const query = { userId };

  if (filters.status !== undefined) {
    query.status = filters.status;
  } else {
    query.status = ACCOUNT_STATUS.ACTIVE;
  }

  return Account.find(query)
    .sort({ createdAt: -1 })
    .lean();
};

// GET /api/v1/accounts/:accountId
const getAccountById = async (userId, accountId) => {
  const account = await Account.findOne({
    userId,
    accountId,
  }).lean();

  if (!account) {
    throw createError(404, "Account not found.");
  }

  return account;
};

// PATCH /api/v1/accounts/:accountId
const updateAccount = async (userId, accountId, updateData) => {
  const name = updateData.name.trim();

  try {
    const account = await Account.findOneAndUpdate(
      {
        userId,
        accountId,
        status: ACCOUNT_STATUS.ACTIVE,
      },
      {
        $set: {
          name,
          nameNormalized: normalizeName(name),
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      }
    ).lean();

    if (!account) {
      throw createError(404, "Active account not found.");
    }

    return account;
  } catch (error) {
    if (error.code === 11000) {
      throw createError(
        409,
        "An active account with this name already exists."
      );
    }

    throw error;
  }
};

module.exports = {
  createAccount,
  listAccounts,
  getAccountById,
  updateAccount,
};
