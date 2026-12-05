
const { z } = require("zod");
const {
  ACCOUNT_TYPE,
  ACCOUNT_STATUS,
} = require("../constants/codes");

const accountTypes = Object.values(ACCOUNT_TYPE);
const accountStatuses = Object.values(ACCOUNT_STATUS);

// Accept YYYY-MM-DD or a valid ISO datetime.
const openingDateSchema = z
  .string()
  .trim()
  .refine((value) => {
    // Validate date-only strings without accepting invalid dates
    // such as 2026-02-30.
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const date = new Date(`${value}T00:00:00.000Z`);

      return (
        !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
      );
    }

    // Otherwise, accept valid ISO datetime strings.
    return (
      /^\d{4}-\d{2}-\d{2}T/.test(value) &&
      !Number.isNaN(Date.parse(value))
    );
  }, "Opening date must be a valid YYYY-MM-DD or ISO datetime.")
  .transform((value) => new Date(value));

// POST /api/v1/accounts
const createAccountSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Account name must contain at least 2 characters.")
      .max(50, "Account name cannot exceed 50 characters."),

    accountType: z
      .number()
      .int()
      .refine(
        (value) => accountTypes.includes(value),
        "Invalid account type."
      ),

    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, "Currency must be a valid 3-letter code."),

    openingBalanceMinor: z
      .number()
      .int()
      .safe()
      .nonnegative("Opening balance cannot be negative."),

    openingDate: openingDateSchema,
  })
  .strict();

// PATCH /api/v1/accounts/:accountId
// Only the account name is editable through this endpoint.
const updateAccountSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Account name must contain at least 2 characters.")
      .max(50, "Account name cannot exceed 50 characters."),
  })
  .strict();

// Route parameter validation
const accountIdParamSchema = z
  .object({
    accountId: z
      .string()
      .regex(/^[1-9]\d*$/, "Invalid account ID.")
      .transform(Number)
      .refine(Number.isSafeInteger, "Account ID is too large."),
  })
  .strict();

// GET /api/v1/accounts?status=0
const listAccountsQuerySchema = z
  .object({
    status: z
      .enum(["0", "1"])
      .transform(Number)
      .optional(),
  })
  .strict();

module.exports = {
  createAccountSchema,
  updateAccountSchema,
  accountIdParamSchema,
  listAccountsQuerySchema,
};
