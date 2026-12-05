  const mongoose = require("mongoose");

  const User = require("../models/User");
  const Account = require("../models/Account");
  const Transaction = require("../models/Transaction");

  const { getNextSequence } = require("./counterService");

  const { DEFAULT_CATEGORIES } = require("../constants/categories");

  const {
    TRANSACTION_TYPE,
    CATEGORY_TYPE,
    CATEGORY_SOURCE,
    ACCOUNT_CLASS,
    ACCOUNT_STATUS,
    STATUS,
  } = require("../constants/codes");

  const createError = (status, message) => {
    const error = new Error(message);
    error.status = status;
    return error;
  };

  const isSafePositiveInteger = (value) =>
    Number.isSafeInteger(value) && value > 0;

  const getCurrencyDigits = (currency) => {
    try {
      return new Intl.NumberFormat("en", {
        style: "currency",
        currency,
      }).resolvedOptions().maximumFractionDigits;
    } catch {
      throw createError(400, "Unsupported currency.");
    }
  };

  // Converts a decimal string into an exact rational number.
  const decimalToFraction = (value) => {
    const [whole, fraction = ""] = value.split(".");
    const denominator = 10n ** BigInt(fraction.length);
    const numerator =
      BigInt(whole) * denominator +
      BigInt(fraction || "0");

    if (numerator <= 0n) {
      throw createError(400, "Exchange rate must be positive.");
    }

    return { numerator, denominator };
  };

  // Calculates destination minor units using integer arithmetic.
  // Exchange rate means destination major units per source major unit.
  const calculateDestinationAmount = ({
    sourceAmountMinor,
    sourceCurrency,
    destinationCurrency,
    exchangeRate,
  }) => {
    const sourceDigits = getCurrencyDigits(sourceCurrency);
    const destinationDigits = getCurrencyDigits(destinationCurrency);

    const { numerator, denominator } =
      decimalToFraction(exchangeRate);

    const top =
      BigInt(sourceAmountMinor) *
      numerator *
      10n ** BigInt(destinationDigits);

    const bottom =
      denominator *
      10n ** BigInt(sourceDigits);

    // Round half up.
    const rounded = (top + bottom / 2n) / bottom;

    if (
      rounded <= 0n ||
      rounded > BigInt(Number.MAX_SAFE_INTEGER)
    ) {
      throw createError(400, "Converted amount is outside the supported range.");
    }

    return Number(rounded);
  };

  const getAccount = async (userId, accountId, session) => {
    const account = await Account.findOne({
      userId,
      accountId,
      status: ACCOUNT_STATUS.ACTIVE,
    }).session(session);

    if (!account) {
      throw createError(404, "Account not found or inactive.");
    }

    return account;
  };

  const getCategory = async ({
    userId,
    categoryId,
    categoryType,
    categorySource,
    session,
  }) => {
    if (categorySource === CATEGORY_SOURCE.DEFAULT) {
      const category = DEFAULT_CATEGORIES.find(
        (item) =>
          item.categoryId === categoryId &&
          item.type === categoryType
      );

      if (!category) {
        throw createError(400, "Invalid default category.");
      }

      return category;
    }

    if (categorySource === CATEGORY_SOURCE.CUSTOM) {
      const user = await User.findOne({ userId })
        .select("customCategories")
        .session(session);

      const category = user?.customCategories.find(
        (item) =>
          item.categoryId === categoryId &&
          item.type === categoryType
      );

      if (!category || category.status !== 0) {
        throw createError(400, "Custom category not found or inactive.");
      }

      return category;
    }

    throw createError(400, "Invalid category source.");
  };

  const buildSinglePosting = (account, amountMinor, direction) => {
    let balanceDeltaMinor;

    if (direction === "expense") {
      balanceDeltaMinor =
        account.accountClass === ACCOUNT_CLASS.ASSET
          ? -amountMinor
          : amountMinor;
    } else if (direction === "income") {
      if (account.accountClass !== ACCOUNT_CLASS.ASSET) {
        throw createError(400, "Income must be received into an asset account.");
      }

      balanceDeltaMinor = amountMinor;
    } else if (direction === "refund") {
      balanceDeltaMinor =
        account.accountClass === ACCOUNT_CLASS.ASSET
          ? amountMinor
          : -amountMinor;
    } else {
      throw createError(500, "Invalid posting direction.");
    }

    return {
      accountId: account.accountId,
      accountClass: account.accountClass,
      currency: account.currency,
      amountMinor,
      balanceDeltaMinor,
    };
  };

  const createTransaction = async (userId, input) => {
    if (!isSafePositiveInteger(userId)) {
      throw createError(401, "Invalid authenticated user.");
    }
    if (
      input.recurringTransactionId != null &&
      (
        !isSafePositiveInteger(input.recurringTransactionId) ||
        !(input.recurrenceOccurrenceAt instanceof Date) ||
        Number.isNaN(input.recurrenceOccurrenceAt.getTime())
      )
    ) {
      throw createError(
        400,
        "Invalid recurring transaction occurrence metadata."
      );
    }
    const session = await mongoose.startSession();
    let createdTransaction;

    try {
      await session.withTransaction(async () => {
        const type = input.type;
        let category;
        let postings = [];
        let originalTransaction = null;
        let destinationAmountMinor;
        let exchangeRate;

        const sourceAccount = await getAccount(
          userId,
          input.accountId,
          session
        );

        if (sourceAccount.currency !== input.currency) {
          throw createError(
            400,
            "Transaction currency must match the account currency."
          );
        }

        // EXPENSE
        if (type === TRANSACTION_TYPE.EXPENSE) {
          category = await getCategory({
            userId,
            categoryId: input.categoryId,
            categoryType: CATEGORY_TYPE.EXPENSE,
            categorySource: input.categorySource,
            session,
          });

          postings = [
            buildSinglePosting(
              sourceAccount,
              input.amountMinor,
              "expense"
            ),
          ];
        }

        // INCOME
        else if (type === TRANSACTION_TYPE.INCOME) {
          category = await getCategory({
            userId,
            categoryId: input.categoryId,
            categoryType: CATEGORY_TYPE.INCOME,
            categorySource: input.categorySource,
            session,
          });

          postings = [
            buildSinglePosting(
              sourceAccount,
              input.amountMinor,
              "income"
            ),
          ];
        }

        // TRANSFER
        else if (type === TRANSACTION_TYPE.TRANSFER) {
          if (sourceAccount.accountClass !== ACCOUNT_CLASS.ASSET) {
            throw createError(
              400,
              "Transfers must originate from an asset account."
            );
          }

          const destinationAccount = await getAccount(
            userId,
            input.destinationAccountId,
            session
          );

          if (
            destinationAccount.accountId === sourceAccount.accountId
          ) {
            throw createError(
              400,
              "Source and destination accounts must be different."
            );
          }

          if (
            destinationAccount.accountClass !== ACCOUNT_CLASS.ASSET &&
            destinationAccount.accountClass !== ACCOUNT_CLASS.LIABILITY
          ) {
            throw createError(400, "Invalid destination account.");
          }

          if (
            destinationAccount.accountClass === ACCOUNT_CLASS.LIABILITY &&
            destinationAccount.accountType !== 2
          ) {
            throw createError(400, "Invalid liability destination.");
          }

          if (sourceAccount.currency === destinationAccount.currency) {
            if (
              input.exchangeRate != null ||
              input.destinationAmountMinor != null
            ) {
              throw createError(
                400,
                "Same-currency transfers must not specify a conversion."
              );
            }

            destinationAmountMinor = input.amountMinor;
          } else {
            if (
              input.exchangeRate == null ||
              input.destinationAmountMinor == null
            ) {
              throw createError(
                400,
                "Cross-currency transfers require an exchange rate and destination amount."
              );
            }

            destinationAmountMinor = calculateDestinationAmount({
              sourceAmountMinor: input.amountMinor,
              sourceCurrency: sourceAccount.currency,
              destinationCurrency: destinationAccount.currency,
              exchangeRate: input.exchangeRate,
            });

            if (
              destinationAmountMinor !== input.destinationAmountMinor
            ) {
              throw createError(
                400,
                "Destination amount does not match the exchange rate calculation."
              );
            }

            exchangeRate = mongoose.Types.Decimal128.fromString(
              input.exchangeRate
            );
          }

          postings = [
            {
              accountId: sourceAccount.accountId,
              accountClass: sourceAccount.accountClass,
              currency: sourceAccount.currency,
              amountMinor: input.amountMinor,
              balanceDeltaMinor: -input.amountMinor,
            },
            {
              accountId: destinationAccount.accountId,
              accountClass: destinationAccount.accountClass,
              currency: destinationAccount.currency,
              amountMinor: destinationAmountMinor,
              balanceDeltaMinor:
                destinationAccount.accountClass === ACCOUNT_CLASS.ASSET
                  ? destinationAmountMinor
                  : -destinationAmountMinor,
            },
          ];
        }

        // REFUND
        else if (type === TRANSACTION_TYPE.REFUND) {
          originalTransaction = await Transaction.findOne({
            userId,
            transactionId: input.originalTransactionId,
            type: TRANSACTION_TYPE.EXPENSE,
            status: STATUS.ACTIVE,
          }).session(session);

          if (!originalTransaction) {
            throw createError(
              404,
              "Original expense not found or inactive."
            );
          }

          if (
            originalTransaction.currency !== input.currency ||
            originalTransaction.categoryId !== input.categoryId ||
            originalTransaction.categorySource !== input.categorySource
          ) {
            throw createError(
              400,
              "Refund currency and category must match the original expense."
            );
          }

          // Atomic conditional update prevents over-refunding,
          // including concurrent refund requests.
          const updatedOriginal = await Transaction.findOneAndUpdate(
            {
              _id: originalTransaction._id,
              userId,
              status: STATUS.ACTIVE,
              $expr: {
                $gte: [
                  {
                    $subtract: [
                      "$amountMinor",
                      { $ifNull: ["$refundedAmountMinor", 0] },
                    ],
                  },
                  input.amountMinor,
                ],
              },
            },
            {
              $inc: {
                refundedAmountMinor: input.amountMinor,
              },
            },
            {
              returnDocument: "after",
              session,
            }
          );

          if (!updatedOriginal) {
            throw createError(
              409,
              "Refund exceeds the remaining refundable amount."
            );
          }

          // Reuse the original expense's category metadata. A custom
          // category may have been deactivated since the expense was created.
          category = {
            categoryId: originalTransaction.categoryId,
            type: originalTransaction.categoryType,
            source: originalTransaction.categorySource,
          };

          postings = [
            buildSinglePosting(
              sourceAccount,
              input.amountMinor,
              "refund"
            ),
          ];
        } else {
          throw createError(400, "Unsupported transaction type.");
        }

        const transactionId = await getNextSequence(
          "transactions",
          session
        );

              const transactionData = {
          transactionId,
          userId,
          type,
          amountMinor: input.amountMinor,
          currency: input.currency,
          postings,
          note: input.note || "",
          date: input.date || new Date(),
          status: STATUS.ACTIVE,
        };

        // Internal recurring transaction metadata.
        // These fields are supplied by the scheduler, never by public API input.
        if (input.recurringTransactionId != null) {
          transactionData.recurringTransactionId =
            input.recurringTransactionId;

          transactionData.recurrenceOccurrenceAt =
            input.recurrenceOccurrenceAt;
        }

        if (category) {
          transactionData.categoryId = category.categoryId;
          transactionData.categoryType = category.type;
          transactionData.categorySource =
            input.categorySource ??
            (category.source ?? input.categorySource);
        }

        if (originalTransaction) {
          transactionData.originalTransactionId =
            originalTransaction.transactionId;
        }

        if (exchangeRate) {
          transactionData.exchangeRate = exchangeRate;
        }

        const [transaction] = await Transaction.create(
          [transactionData],
          { session }
        );

        createdTransaction = transaction;
      });

      return createdTransaction;
    
  } catch (error) {
    if (error.code === 11000) {
      // Recover safely if this exact recurring occurrence
      // was already created by an earlier scheduler attempt.
      if (
        input.recurringTransactionId != null &&
        input.recurrenceOccurrenceAt instanceof Date
      ) {
        const existingOccurrence = await Transaction.findOne({
          userId,
          recurringTransactionId: input.recurringTransactionId,
          recurrenceOccurrenceAt: input.recurrenceOccurrenceAt,
        });

        if (existingOccurrence) {
          return existingOccurrence;
        }
      }

      throw createError(409, "Duplicate transaction identifier.");
    }

    throw error;
  } finally {
    await session.endSession();
  }
};


  // Converts a major-unit amount string into exact minor units for a currency.
  // Returns null when the input is not a valid amount for that currency.
  const amountToMinorUnits = (value, currency) => {
    if (!/^\d+(?:\.\d+)?$/.test(value)) {
      return null;
    }

    const digits = getCurrencyDigits(currency);
    const [whole, fraction = ""] = value.split(".");

    // Do not silently round a search amount with excessive decimal places.
    if (fraction.length > digits) {
      return null;
    }

    const paddedFraction = fraction.padEnd(digits, "0");
    const multiplier = 10n ** BigInt(digits);
    const minor =
      BigInt(whole) * multiplier +
      BigInt(paddedFraction || "0");

    if (minor > BigInt(Number.MAX_SAFE_INTEGER)) {
      return null;
    }

    return Number(minor);
  };

  const listTransactions = async (userId, filters = {}) => {
    const page = filters.page || 1;
    const limit = filters.limit || 20;
    const skip = (page - 1) * limit;

    // Every transaction query is scoped to the authenticated user.
    const query = {
      userId,
      status: STATUS.ACTIVE,
    };

    if (filters.type !== undefined) {
      query.type = filters.type;
    }

    if (filters.categoryId !== undefined) {
      query.categoryId = filters.categoryId;
    }

    if (filters.categorySource !== undefined) {
      query.categorySource = filters.categorySource;
    }

    if (filters.accountId !== undefined) {
      query["postings.accountId"] = filters.accountId;
    }

    // Amount range filters are expressed in minor currency units.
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

    if (filters.startDate || filters.endDate) {
      query.date = {};

      if (filters.startDate) {
        query.date.$gte = new Date(filters.startDate);
      }

      if (filters.endDate) {
        query.date.$lte = new Date(filters.endDate);
      }
    }

    if (filters.search) {
      const escaped = filters.search.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      );
      const searchRegex = new RegExp(escaped, "i");
      const searchConditions = [{ note: searchRegex }];

      // Match default category names.
      const matchingDefaultCategories = DEFAULT_CATEGORIES.filter(
        (category) => searchRegex.test(category.name)
      );

      matchingDefaultCategories.forEach((category) => {
        searchConditions.push({
          categoryId: category.categoryId,
          categorySource: CATEGORY_SOURCE.DEFAULT,
        });
      });

      // Include inactive custom categories so historical transactions
      // remain searchable after a category is deactivated.
      const user = await User.findOne({ userId })
        .select("customCategories")
        .lean();

      const matchingCustomCategories = (user?.customCategories || []).filter(
        (category) => searchRegex.test(category.name)
      );

      matchingCustomCategories.forEach((category) => {
        searchConditions.push({
          categoryId: category.categoryId,
          categorySource: CATEGORY_SOURCE.CUSTOM,
        });
      });

      // Numeric search is an exact amount match in major currency units.
      // Convert separately for each currency represented in this user's data.
      if (/^\d+(?:\.\d+)?$/.test(filters.search)) {
        const currencies = await Transaction.distinct("currency", {
          userId,
          status: STATUS.ACTIVE,
        });

        currencies.forEach((currency) => {
          const amountMinor = amountToMinorUnits(filters.search, currency);

          if (amountMinor !== null) {
            searchConditions.push({
              currency,
              amountMinor,
            });
          }
        });
      }

      query.$or = searchConditions;
    }

    const [transactions, total] = await Promise.all([
      Transaction.find(query)
        .sort({ date: -1, transactionId: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      Transaction.countDocuments(query),
    ]);

    return {
      transactions,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  };

  const getTransactionById = async (userId, transactionId) => {
    const transaction = await Transaction.findOne({
      userId,
      transactionId,
      status: STATUS.ACTIVE,
    }).lean();

    if (!transaction) {
      throw createError(404, "Transaction not found.");
    }

    return transaction;
  };

  const deleteTransaction = async (userId, transactionId) => {
    const session = await mongoose.startSession();

    try {
      await session.withTransaction(async () => {
        const transaction = await Transaction.findOne({
          userId,
          transactionId,
          status: STATUS.ACTIVE,
        }).session(session);

        if (!transaction) {
          throw createError(404, "Transaction not found.");
        }

        if (transaction.type === TRANSACTION_TYPE.EXPENSE) {
          const activeRefunds = await Transaction.exists({
            userId,
            originalTransactionId: transactionId,
            type: TRANSACTION_TYPE.REFUND,
            status: STATUS.ACTIVE,
          }).session(session);

          if (activeRefunds) {
            throw createError(
              409,
              "Delete active refunds before deleting the original expense."
            );
          }
        }

        if (transaction.type === TRANSACTION_TYPE.REFUND) {
          const original = await Transaction.findOneAndUpdate(
            {
              userId,
              transactionId: transaction.originalTransactionId,
              type: TRANSACTION_TYPE.EXPENSE,
              status: STATUS.ACTIVE,
              refundedAmountMinor: {
                $gte: transaction.amountMinor,
              },
            },
            {
              $inc: {
                refundedAmountMinor: -transaction.amountMinor,
              },
            },
            {
              returnDocument: "after",
              session,
            }
          );

          if (!original) {
            throw createError(
              409,
              "Could not reverse the refund accounting adjustment."
            );
          }
        }

        transaction.status = STATUS.DELETED;
        await transaction.save({ session });
      });

      return {
        transactionId,
        deleted: true,
      };
    } finally {
      await session.endSession();
    }
  };
  const updateTransaction = async (userId, transactionId, updates) => {
    const updateData = {};

    if (Object.prototype.hasOwnProperty.call(updates, "note")) {
      updateData.note = updates.note;
    }

    if (Object.prototype.hasOwnProperty.call(updates, "date")) {
      updateData.date = updates.date;
    }

    const transaction = await Transaction.findOneAndUpdate(
      {
        userId,
        transactionId,
        status: STATUS.ACTIVE,
      },
      {
        $set: updateData,
      },
      {
        returnDocument: "after",
        runValidators: true,
      }
    ).lean();

    if (!transaction) {
      throw createError(404, "Transaction not found.");
    }

    return transaction;
  };

  module.exports = {
    createTransaction,
    listTransactions,
    getTransactionById,
    updateTransaction,
    deleteTransaction,
  };