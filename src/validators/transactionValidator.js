
const { z } = require("zod");

const {
  TRANSACTION_TYPE,
  CATEGORY_TYPE,
  CATEGORY_SOURCE,
} = require("../constants/codes");

const positiveInteger = z
  .number()
  .int()
  .positive()
  .safe();

const currencySchema = z
  .string()
  .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter uppercase ISO code.");

const dateSchema = z
  .string()
  .datetime({ offset: true })
  .transform((value) => new Date(value));

const createTransactionSchema = z
  .object({
    type: z
      .number()
      .int()
      .refine(
        (value) => Object.values(TRANSACTION_TYPE).includes(value),
        "Invalid transaction type."
      ),

    amountMinor: positiveInteger,

    currency: currencySchema,

    accountId: positiveInteger,

    // Required for transfers.
    destinationAccountId: positiveInteger.optional(),

    // Required for cross-currency transfers.
    destinationAmountMinor: positiveInteger.optional(),
    exchangeRate: z
      .string()
      .max(30, "Exchange rate is too long.")
      .regex(
        /^\d+(\.\d+)?$/,
        "Exchange rate must be a positive decimal string."
      )
      .refine(
        (value) => /[1-9]/.test(value),
        "Exchange rate must be greater than zero."
      )
      .optional(),

    categoryId: positiveInteger.optional(),

    categoryType: z
      .number()
      .int()
      .refine(
        (value) => Object.values(CATEGORY_TYPE).includes(value),
        "Invalid category type."
      )
      .optional(),

    categorySource: z
      .number()
      .int()
      .refine(
        (value) => Object.values(CATEGORY_SOURCE).includes(value),
        "Invalid category source."
      )
      .optional(),

    originalTransactionId: positiveInteger.optional(),

    note: z
      .string()
      .trim()
      .max(500)
      .optional()
      .default(""),

    date: dateSchema.optional(),

  })
  .strict()
  .superRefine((data, ctx) => {
    const addIssue = (path, message) => {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path,
        message,
      });
    };

    const isExpense = data.type === TRANSACTION_TYPE.EXPENSE;
    const isIncome = data.type === TRANSACTION_TYPE.INCOME;
    const isTransfer = data.type === TRANSACTION_TYPE.TRANSFER;
    const isRefund = data.type === TRANSACTION_TYPE.REFUND;

    if (isTransfer) {
      if (data.destinationAccountId == null) {
        addIssue(
          ["destinationAccountId"],
          "Destination account is required for transfers."
        );
      }

      if (data.destinationAccountId === data.accountId) {
        addIssue(
          ["destinationAccountId"],
          "Source and destination accounts must be different."
        );
      }

      if (
        data.categoryId != null ||
        data.categoryType != null ||
        data.categorySource != null
      ) {
        addIssue(
          ["categoryId"],
          "Transfers cannot have a category."
        );
      }

      if (data.originalTransactionId != null) {
        addIssue(
          ["originalTransactionId"],
          "Transfers cannot reference an original transaction."
        );
      }

      const isCrossCurrency =
        data.destinationAmountMinor != null ||
        data.exchangeRate != null;

      if (
        isCrossCurrency &&
        data.destinationAmountMinor == null
      ) {
        addIssue(
          ["destinationAmountMinor"],
          "Destination amount is required for cross-currency transfers."
        );
      }

      if (
        isCrossCurrency &&
        data.exchangeRate == null
      ) {
        addIssue(
          ["exchangeRate"],
          "Exchange rate is required for cross-currency transfers."
        );
      }
    } else {
      if (data.destinationAccountId != null) {
        addIssue(
          ["destinationAccountId"],
          "Destination account is only allowed for transfers."
        );
      }

      if (data.destinationAmountMinor != null) {
        addIssue(
          ["destinationAmountMinor"],
          "Destination amount is only allowed for transfers."
        );
      }

      if (data.exchangeRate != null) {
        addIssue(
          ["exchangeRate"],
          "Exchange rate is only allowed for transfers."
        );
      }

      if (data.categoryId == null) {
        addIssue(["categoryId"], "Category is required.");
      }

      if (data.categorySource == null) {
        addIssue(["categorySource"], "Category source is required.");
      }

      if (isExpense && data.categoryType !== CATEGORY_TYPE.EXPENSE) {
        addIssue(
          ["categoryType"],
          "Expense transactions require an expense category."
        );
      }

      if (isIncome && data.categoryType !== CATEGORY_TYPE.INCOME) {
        addIssue(
          ["categoryType"],
          "Income transactions require an income category."
        );
      }

      if (isRefund && data.categoryType !== CATEGORY_TYPE.EXPENSE) {
        addIssue(
          ["categoryType"],
          "Refunds require an expense category."
        );
      }

      if (isRefund && data.originalTransactionId == null) {
        addIssue(
          ["originalTransactionId"],
          "Refunds must reference an original transaction."
        );
      }

      if (!isRefund && data.originalTransactionId != null) {
        addIssue(
          ["originalTransactionId"],
          "Only refunds can reference an original transaction."
        );
      }
    }
  });

const transactionIdParamSchema = z.object({
  transactionId: z
    .string()
    .regex(/^[1-9]\d*$/, "Invalid transaction ID.")
    .transform(Number)
    .refine(Number.isSafeInteger, "Transaction ID is too large."),
}).strict();


const queryPositiveInteger = z
  .string()
  .regex(/^[1-9]\d*$/, "Must be a positive integer.")
  .transform(Number)
  .refine(Number.isSafeInteger, "Value is too large.");

const queryNonNegativeInteger = z
  .string()
  .regex(/^(0|[1-9]\d*)$/, "Must be a non-negative integer.")
  .transform(Number)
  .refine(Number.isSafeInteger, "Value is too large.");

const listTransactionsQuerySchema = z
  .object({
    page: z
      .string()
      .regex(/^[1-9]\d*$/)
      .default("1")
      .transform(Number)
      .pipe(z.number().int().safe()),

    limit: z
      .string()
      .regex(/^[1-9]\d*$/)
      .default("20")
      .transform(Number)
      .pipe(z.number().int().min(1).max(100)),

    type: z
      .string()
      .regex(/^[0-3]$/, "Invalid transaction type.")
      .transform(Number)
      .optional(),

    categoryId: queryPositiveInteger.optional(),

    categorySource: z
      .string()
      .regex(/^[0-1]$/, "Invalid category source.")
      .transform(Number)
      .optional(),

    accountId: queryPositiveInteger.optional(),

    minAmountMinor: queryNonNegativeInteger.optional(),

    maxAmountMinor: queryNonNegativeInteger.optional(),

    startDate: z
      .string()
      .datetime({ offset: true })
      .optional(),

    endDate: z
      .string()
      .datetime({ offset: true })
      .optional(),

    search: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.startDate &&
      data.endDate &&
      new Date(data.startDate) > new Date(data.endDate)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "End date must be after start date.",
      });
    }

    if (
      data.minAmountMinor !== undefined &&
      data.maxAmountMinor !== undefined &&
      data.minAmountMinor > data.maxAmountMinor
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["maxAmountMinor"],
        message: "Maximum amount must be greater than or equal to minimum amount.",
      });
    }
  });
  const updateTransactionSchema = z
  .object({
    note: z.string().trim().max(500).optional(),

    date: z
      .string()
      .datetime({ offset: true })
      .transform((value) => new Date(value))
      .optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    { message: "At least one field (note or date) is required." }
  );

module.exports = {
  createTransactionSchema,
  transactionIdParamSchema,
  listTransactionsQuerySchema,
  updateTransactionSchema,
};
