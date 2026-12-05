

const mongoose = require("mongoose");

const {
  ACCOUNT_TYPE,
  ACCOUNT_CLASS,
  ACCOUNT_STATUS,
} = require("../constants/codes");

const ACCOUNT_CLASS_BY_TYPE = Object.freeze({
  [ACCOUNT_TYPE.CASH]: ACCOUNT_CLASS.ASSET,
  [ACCOUNT_TYPE.BANK]: ACCOUNT_CLASS.ASSET,
  [ACCOUNT_TYPE.CREDIT_CARD]: ACCOUNT_CLASS.LIABILITY,
  [ACCOUNT_TYPE.WALLET]: ACCOUNT_CLASS.ASSET,
  [ACCOUNT_TYPE.SAVINGS]: ACCOUNT_CLASS.ASSET,
});

const accountSchema = new mongoose.Schema(
  {
    accountId: {
      type: Number,
      required: true,
      immutable: true,
      min: 1,
      validate: {
        validator: Number.isSafeInteger,
        message: "Account ID must be a safe integer.",
      },
    },

    userId: {
      type: Number,
      required: true,
      immutable: true,
      min: 1,
      index: true,
    },

    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 50,
    },

    nameNormalized: {
      type: String,
      required: true,
      select: false,
    },

    accountType: {
      type: Number,
      required: true,
      enum: Object.values(ACCOUNT_TYPE),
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
      minlength: 3,
      maxlength: 3,
      match: /^[A-Z]{3}$/,
    },

    openingBalanceMinor: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isSafeInteger,
        message: "Opening balance must be a safe integer.",
      },
    },

    openingDate: {
      type: Date,
      required: true,
      validate: {
        validator: (value) => value <= new Date(),
        message: "Opening date cannot be in the future.",
      },
    },

    status: {
      type: Number,
      required: true,
      enum: Object.values(ACCOUNT_STATUS),
      default: ACCOUNT_STATUS.ACTIVE,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    strict: true,
  }
);

// Normalize account names before validation.
accountSchema.pre("validate", function () {
  if (this.name) {
    this.nameNormalized = this.name
      .trim()
      .normalize("NFKC")
      .toLowerCase();
  }

  // Account class is derived from account type.
  if (this.accountType !== undefined) {
    this.accountClass = ACCOUNT_CLASS_BY_TYPE[this.accountType];
  }
});

// Account IDs are globally unique.
accountSchema.index(
  { accountId: 1 },
  { unique: true }
);

// Efficient account listing by user and status.
accountSchema.index(
  { userId: 1, status: 1 },
  { name: "accounts_by_user_status" }
);

// Active account names must be unique per user.
accountSchema.index(
  { userId: 1, nameNormalized: 1 },
  {
    unique: true,
    name: "unique_active_account_name_per_user",
    partialFilterExpression: {
      status: ACCOUNT_STATUS.ACTIVE,
    },
  }
);

module.exports =
  mongoose.models.Account ||
  mongoose.model("Account", accountSchema);
