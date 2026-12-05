
const mongoose = require("mongoose");

const {
  THEME,
  CATEGORY_TYPE,
  STATUS,
  CATEGORY_STATUS
} = require("../constants/codes");


const customCategorySchema = new mongoose.Schema(
  {
    categoryId: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isSafeInteger,
        message: "Category ID must be a safe integer.",
      },
    },

    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 40,
    },

    nameNormalized: {
      type: String,
      required: true,
    },

    type: {
      type: Number,
      required: true,
      enum: Object.values(CATEGORY_TYPE),
    },

    icon: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
    },

    status: {
      type: Number,
      required: true,
      enum: Object.values(CATEGORY_STATUS),
      default: CATEGORY_STATUS.ACTIVE,
    },

    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    _id: false,
    strict: true,
  }
);


const authSessionSchema = new mongoose.Schema(
  {
    sessionId: {
      type: String,
      required: true,
    },
    refreshTokenHash: {
      type: String,
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
    lastUsedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    _id: false,
  }
);


const userSchema = new mongoose.Schema(
  {
    userId: {
      type: Number,
      required: true,
      unique: true,
      immutable: true,
    },

    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },

    passwordHash: {
      type: String,
      required: true,
      select: false,
    },

    baseCurrency: {
      type: String,
      default: "INR",
      uppercase: true,
      match: /^[A-Z]{3}$/,
    },

    timezone: {
      type: String,
      default: "Asia/Kolkata",
    },

    preferences: {
      theme: {
        type: Number,
        enum: Object.values(THEME),
        default: THEME.SYSTEM,
      },
      language: {
        type: String,
        default: "en",
      },
      dateFormat: {
        type: String,
        default: "DD-MM-YYYY",
      },
    },
  
    customCategories: {
      type: [customCategorySchema],
      default: [],
      validate: {
        validator(categories) {
          const ids = categories.map(
            (category) => category.categoryId
          );

          return ids.length === new Set(ids).size;
        },
        message: "Custom category IDs must be unique per user.",
      },
    },

    nextCategoryId: {
      type: Number,
      required: true,
      default: 1,
      min: 1,
      validate: {
        validator: Number.isSafeInteger,
        message: "Next category ID must be a safe integer.",
      },
    },

    sessions: {
      type: [authSessionSchema],
      default: [],
      select: false,
    },

  },
  {
    timestamps: true,
    versionKey: false,
    strict: true,
  }
);

module.exports =
  mongoose.models.User ||
  mongoose.model("User", userSchema);
