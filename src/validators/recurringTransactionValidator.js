
const { z } = require("zod");

const {
  TRANSACTION_TYPE,
  CATEGORY_SOURCE,
  RECURRENCE_FREQUENCY,
  RECURRING_STATUS,
} = require("../constants/codes");

const frequencyValues = Object.values(RECURRENCE_FREQUENCY);
const statusValues = Object.values(RECURRING_STATUS);

const dateSchema = z.coerce.date();

const createRecurringTransactionSchema = z.object({
  transactionType: z
    .number()
    .int()
    .refine(
      (value) =>
        value === TRANSACTION_TYPE.EXPENSE ||
        value === TRANSACTION_TYPE.INCOME,
      "Only expense and income recurrence is supported."
    ),

  amountMinor: z.number().int().positive().refine(
    Number.isSafeInteger,
    "Amount must be a safe integer."
  ),

  currency: z.string().trim().toUpperCase().regex(
    /^[A-Z]{3}$/,
    "Currency must be a valid 3-letter code."
  ),

  accountId: z.number().int().positive().refine(
    Number.isSafeInteger,
    "Account ID must be a safe integer."
  ),

  categoryId: z.number().int().positive().refine(
    Number.isSafeInteger,
    "Category ID must be a safe integer."
  ),

  categorySource: z.number().int().refine(
    (value) => Object.values(CATEGORY_SOURCE).includes(value),
    "Invalid category source."
  ),

  note: z.string().trim().max(500).optional().default(""),

  frequency: z.number().int().refine(
    (value) => frequencyValues.includes(value),
    "Invalid recurrence frequency."
  ),

  interval: z.number().int().min(1).max(365).optional().default(1),

  startDate: dateSchema,

  endDate: dateSchema.nullable().optional().default(null),

  timezone: z.string().trim().min(1).max(100).optional(),

  dayOfWeek: z.number().int().min(0).max(6).nullable().optional(),

  dayOfMonth: z.number().int().min(1).max(31).nullable().optional(),
}).superRefine((data, ctx) => {
  if (data.endDate && data.endDate < data.startDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["endDate"],
      message: "End date cannot be earlier than start date.",
    });
  }

  if (
    data.frequency === RECURRENCE_FREQUENCY.WEEKLY &&
    data.dayOfWeek == null
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["dayOfWeek"],
      message: "Day of week is required for weekly recurrence.",
    });
  }

  if (
    data.frequency === RECURRENCE_FREQUENCY.MONTHLY &&
    data.dayOfMonth == null
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["dayOfMonth"],
      message: "Day of month is required for monthly recurrence.",
    });
  }

  if (
    data.frequency !== RECURRENCE_FREQUENCY.WEEKLY &&
    data.dayOfWeek != null
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["dayOfWeek"],
      message: "Day of week is only applicable to weekly recurrence.",
    });
  }

  if (
    data.frequency !== RECURRENCE_FREQUENCY.MONTHLY &&
    data.dayOfMonth != null
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["dayOfMonth"],
      message: "Day of month is only applicable to monthly recurrence.",
    });
  }
});

const updateRecurringTransactionSchema = z.object({
  amountMinor: z.number().int().positive().refine(Number.isSafeInteger).optional(),

  accountId: z.number().int().positive().refine(Number.isSafeInteger).optional(),

  categoryId: z.number().int().positive().refine(Number.isSafeInteger).optional(),

  categorySource: z.number().int().refine(
    (value) => Object.values(CATEGORY_SOURCE).includes(value)
  ).optional(),

  note: z.string().trim().max(500).optional(),

  frequency: z.number().int().refine(
    (value) => frequencyValues.includes(value)
  ).optional(),

  interval: z.number().int().min(1).max(365).optional(),

  startDate: dateSchema.optional(),

  endDate: dateSchema.nullable().optional(),

  timezone: z.string().trim().min(1).max(100).optional(),

  dayOfWeek: z.number().int().min(0).max(6).nullable().optional(),

  dayOfMonth: z.number().int().min(1).max(31).nullable().optional(),
}).strict().refine(
  (data) => Object.keys(data).length > 0,
  "At least one field must be provided."
);

const recurringTransactionIdParamSchema = z.object({
  recurringTransactionId: z
    .string()
    .regex(/^[1-9]\d*$/, "Invalid recurring transaction ID.")
    .transform(Number)
    .refine(Number.isSafeInteger, "Invalid recurring transaction ID."),
});

const listRecurringTransactionsQuerySchema = z.object({
  status: z.string().regex(/^[0-3]$/).transform(Number)
    .refine((value) => statusValues.includes(value))
    .optional(),

  frequency: z.string().regex(/^[0-3]$/).transform(Number)
    .refine((value) => frequencyValues.includes(value))
    .optional(),
});

module.exports = {
  createRecurringTransactionSchema,
  updateRecurringTransactionSchema,
  recurringTransactionIdParamSchema,
  listRecurringTransactionsQuerySchema,
};
