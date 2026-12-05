
const mongoose = require("mongoose");

const {
  TRANSACTION_TYPE,
  CATEGORY_TYPE,
  CATEGORY_SOURCE,
  ACCOUNT_CLASS,
  STATUS,
  ATTACHMENT_STATUS,
} = require("../constants/codes");

const isSafeInteger = (value) =>
  Number.isSafeInteger(value);

const isPositiveDecimal = (value) => {
  if (value == null) return false;

  const decimal = value.toString();

  return (
    /^\d+(\.\d+)?$/.test(decimal) &&
    /[1-9]/.test(decimal)
  );
};

// Each posting represents the effect on one account.
const postingSchema = new mongoose.Schema(
  {
    accountId: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: isSafeInteger,
        message: "Account ID must be a safe integer.",
      },
    },

    accountClass: {
      type: Number,
      required: true,
      enum: Object.values(ACCOUNT_CLASS),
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
      validate: {
        validator: isSafeInteger,
        message: "Posting amount must be a safe integer.",
      },
    },

    balanceDeltaMinor: {
      type: Number,
      required: true,
      validate: {
        validator: isSafeInteger,
        message: "Balance delta must be a safe integer.",
      },
    },
  },
  { _id: false, strict: true }
);

// Attachment stores metadata only.
// Actual files should be stored in external object storage.
const attachmentSchema = new mongoose.Schema(
  {
    storageKey: {
      type: String,
      trim: true,
      maxlength: 500,
    },

    originalName: {
      type: String,
      trim: true,
      maxlength: 255,
    },

    mimeType: {
      type: String,
      trim: true,
      maxlength: 100,
    },

    sizeBytes: {
      type: Number,
      min: 1,
      validate: {
        validator: (value) =>
          value == null || isSafeInteger(value),
        message: "Attachment size must be a safe integer.",
      },
    },

    status: {
      type: Number,
      enum: Object.values(ATTACHMENT_STATUS),
      default: ATTACHMENT_STATUS.PROCESSING,
    },
  },
  { _id: false, strict: true }
);

const transactionSchema = new mongoose.Schema(
  {
    transactionId: {
      type: Number,
      required: true,
      immutable: true,
      min: 1,
      validate: {
        validator: isSafeInteger,
        message: "Transaction ID must be a safe integer.",
      },
    },

    userId: {
      type: Number,
      required: true,
      immutable: true,
      min: 1,
      index: true,
      validate: {
        validator: isSafeInteger,
        message: "User ID must be a safe integer.",
      },
    },

    type: {
      type: Number,
      required: true,
      enum: Object.values(TRANSACTION_TYPE),
    },

    // For transfers, this is the source amount.
    // For other transaction types, this is the transaction amount.
    amountMinor: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: isSafeInteger,
        message: "Amount must be a safe integer.",
      },
    },

    currency: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      match: /^[A-Z]{3}$/,
    },

    categoryId: {
      type: Number,
      min: 1,
      validate: {
        validator: (value) =>
          value == null || isSafeInteger(value),
        message: "Category ID must be a safe integer.",
      },
    },

    categoryType: {
      type: Number,
      enum: Object.values(CATEGORY_TYPE),
    },

    categorySource: {
      type: Number,
      enum: Object.values(CATEGORY_SOURCE),
    },

    // A transaction can affect one or two accounts.
    postings: {
      type: [postingSchema],
      required: true,
      validate: {
        validator: (value) =>
          Array.isArray(value) &&
          value.length >= 1 &&
          value.length <= 2,
        message: "A transaction must contain one or two postings.",
      },
    },

    // Required only for cross-currency transfers.
    exchangeRate: {
      type: mongoose.Schema.Types.Decimal128,
      default: undefined,
    },

    note: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },

    date: {
      type: Date,
      required: true,
      default: Date.now,
    },

    // Required for refunds. The service will verify ownership
    // and the remaining refundable amount.
    originalTransactionId: {
      type: Number,
      min: 1,
      validate: {
        validator: (value) =>
          value == null || isSafeInteger(value),
        message: "Original transaction ID must be a safe integer.",
      },
    },
    // Total amount refunded against this original expense.
    // Used only on original expense transactions.
    refundedAmountMinor: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: {
        validator: isSafeInteger,
        message: "Refunded amount must be a safe integer.",
      },
    },


    recurringTransactionId: {
      type: Number,
      min: 1,
      validate: {
        validator: (value) =>
          value == null || isSafeInteger(value),
        message: "Recurring transaction ID must be a safe integer.",
      },
    },
    recurrenceOccurrenceAt: {
      type: Date,
      default: undefined,
    },
    attachment: {
      type: attachmentSchema,
      default: undefined,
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

// Cross-field and accounting validation.
transactionSchema.pre("validate", function () {
  const transaction = this;
  const postings = transaction.postings || [];

  const invalidate = (path, message) => {
    transaction.invalidate(path, message);
  };

  // A transaction must affect distinct accounts.
  const accountIds = postings.map((posting) => posting.accountId);

  if (new Set(accountIds).size !== accountIds.length) {
    invalidate("postings", "A transaction cannot post twice to the same account.");
  }

  // Each posting's signed delta must match its amount.
  for (let i = 0; i < postings.length; i += 1) {
    const posting = postings[i];

    if (
      isSafeInteger(posting.amountMinor) &&
      isSafeInteger(posting.balanceDeltaMinor) &&
      Math.abs(posting.balanceDeltaMinor) !== posting.amountMinor
    ) {
      invalidate(
        `postings.${i}.balanceDeltaMinor`,
        "Balance delta magnitude must equal the posting amount."
      );
    }
  }

  const isTransfer = transaction.type === TRANSACTION_TYPE.TRANSFER;
  const isRefund = transaction.type === TRANSACTION_TYPE.REFUND;
  const isExpense = transaction.type === TRANSACTION_TYPE.EXPENSE;
  const isIncome = transaction.type === TRANSACTION_TYPE.INCOME;

  if (isTransfer) {
    if (postings.length !== 2) {
      invalidate("postings", "A transfer must have exactly two postings.");
    }

    if (
      transaction.categoryId != null ||
      transaction.categoryType != null ||
      transaction.categorySource != null
    ) {
      invalidate("categoryId", "Transfers cannot have a category.");
    }

    if (transaction.originalTransactionId != null) {
      invalidate("originalTransactionId", "Transfers cannot reference a refund transaction.");
    }

    if (postings.length === 2) {
      const [source, destination] = postings;

      const sameCurrency = source.currency === destination.currency;

      if (sameCurrency && transaction.exchangeRate != null) {
        invalidate("exchangeRate", "Same-currency transfers must not specify an exchange rate.");
      }

      if (!sameCurrency && !isPositiveDecimal(transaction.exchangeRate)) {
        invalidate("exchangeRate", "Cross-currency transfers require a positive exchange rate.");
      }

      const assetToAsset =
        source.accountClass === ACCOUNT_CLASS.ASSET &&
        destination.accountClass === ACCOUNT_CLASS.ASSET &&
        source.balanceDeltaMinor < 0 &&
        destination.balanceDeltaMinor > 0;

      const assetToLiability =
        source.accountClass === ACCOUNT_CLASS.ASSET &&
        destination.accountClass === ACCOUNT_CLASS.LIABILITY &&
        source.balanceDeltaMinor < 0 &&
        destination.balanceDeltaMinor < 0;

      if (!assetToAsset && !assetToLiability) {
        invalidate(
          "postings",
          "Transfer postings must represent an asset-to-asset transfer or an asset-to-liability payment."
        );
      }

      if (
        source.amountMinor !== transaction.amountMinor ||
        source.currency !== transaction.currency
      ) {
        invalidate(
          "amountMinor",
          "A transfer's top-level amount and currency must match its source posting."
        );
      }
    }
  } else {
    if (postings.length !== 1) {
      invalidate("postings", "Expenses, income and refunds must have exactly one posting.");
    }

    if (transaction.exchangeRate != null) {
      invalidate("exchangeRate", "Exchange rates are only supported for transfers.");
    }

    if (postings.length === 1) {
      const posting = postings[0];

      if (
        posting.amountMinor !== transaction.amountMinor ||
        posting.currency !== transaction.currency
      ) {
        invalidate(
          "amountMinor",
          "Transaction amount and currency must match its posting."
        );
      }

      if (isExpense) {
        const validExpense =
          (posting.accountClass === ACCOUNT_CLASS.ASSET &&
            posting.balanceDeltaMinor < 0) ||
          (posting.accountClass === ACCOUNT_CLASS.LIABILITY &&
            posting.balanceDeltaMinor > 0);

        if (!validExpense) {
          invalidate("postings", "Expense posting has an invalid balance direction.");
        }
      }

      if (isIncome) {
        const validIncome =
          posting.accountClass === ACCOUNT_CLASS.ASSET &&
          posting.balanceDeltaMinor > 0;

        if (!validIncome) {
          invalidate("postings", "Income must increase an asset account.");
        }
      }

      if (isRefund) {
        const validRefund =
          (posting.accountClass === ACCOUNT_CLASS.ASSET &&
            posting.balanceDeltaMinor > 0) ||
          (posting.accountClass === ACCOUNT_CLASS.LIABILITY &&
            posting.balanceDeltaMinor < 0);

        if (!validRefund) {
          invalidate("postings", "Refund posting has an invalid balance direction.");
        }
      }
    }

    if (transaction.categoryId == null) {
      invalidate("categoryId", "A category is required for this transaction.");
    }

    if (transaction.categorySource == null) {
      invalidate("categorySource", "Category source is required.");
    }

    if (isExpense && transaction.categoryType !== CATEGORY_TYPE.EXPENSE) {
      invalidate("categoryType", "Expense transactions require an expense category.");
    }

    if (isIncome && transaction.categoryType !== CATEGORY_TYPE.INCOME) {
      invalidate("categoryType", "Income transactions require an income category.");
    }

    if (isRefund && transaction.categoryType !== CATEGORY_TYPE.EXPENSE) {
      invalidate("categoryType", "Refunds must use an expense category.");
    }

    if (isRefund && transaction.originalTransactionId == null) {
      invalidate("originalTransactionId", "Refunds must reference an original transaction.");
    }

    if (!isRefund && transaction.originalTransactionId != null) {
      invalidate("originalTransactionId", "Only refunds can reference an original transaction.");
    }
  }
});

// Indexes.
transactionSchema.index(
  { transactionId: 1 },
  { unique: true }
);

transactionSchema.index({
  userId: 1,
  date: -1,
});

transactionSchema.index({
  userId: 1,
  status: 1,
  date: -1,
});

transactionSchema.index({
  userId: 1,
  type: 1,
  date: -1,
});

transactionSchema.index({
  userId: 1,
  categoryId: 1,
  categorySource: 1,
  date: -1,
});

transactionSchema.index({
  userId: 1,
  "postings.accountId": 1,
  status: 1,
  date: -1,
});

transactionSchema.index({
  userId: 1,
  originalTransactionId: 1,
  status: 1,
});
// A recurring schedule can generate only one transaction
// for a particular scheduled occurrence.
transactionSchema.index(
  {
    userId: 1,
    recurringTransactionId: 1,
    recurrenceOccurrenceAt: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      recurringTransactionId: { $exists: true },
      recurrenceOccurrenceAt: { $exists: true },
    },
  }
);
module.exports =
  mongoose.models.Transaction ||
  mongoose.model("Transaction", transactionSchema);
