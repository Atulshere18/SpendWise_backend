
const { z } = require("zod");

const safePositiveInteger = z.coerce
  .number()
  .int()
  .positive()
  .refine(Number.isSafeInteger, "Must be a safe integer.");

const safeNonNegativeInteger = z
  .number()
  .int()
  .nonnegative()
  .refine(Number.isSafeInteger, "Must be a safe integer.");

const currencySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "Currency must be a valid 3-letter code.");

const optionalDateSchema = z
  .union([z.coerce.date(), z.null()])
  .optional();

const createSavingsGoalSchema = z
  .object({
    name: z.string().trim().min(1).max(100),

    description: z
      .string()
      .trim()
      .max(500)
      .optional()
      .default(""),

    currency: currencySchema,

    targetAmountMinor: safePositiveInteger,

    targetDate: optionalDateSchema,
  })
  .strict();

const updateSavingsGoalSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),

    description: z.string().trim().max(500).optional(),

    targetAmountMinor: safePositiveInteger.optional(),

    targetDate: optionalDateSchema,
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    "At least one field must be provided."
  );

const savingsGoalIdParamSchema = z.object({
  goalId: safePositiveInteger,
});

const savingsGoalAllocationSchema = z
  .object({
    accountId: safePositiveInteger,

    amountMinor: safePositiveInteger,

    note: z.string().trim().max(250).optional().default(""),

    date: z.coerce.date().optional(),
  })
  .strict();

const listSavingsGoalsQuerySchema = z
  .object({
    status: z.enum(["0", "1", "2"]).optional(),

    currency: currencySchema.optional(),

    page: z.coerce.number().int().positive().default(1),

    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(100)
      .default(20),

    sortBy: z
      .enum(["createdAt", "targetDate", "name", "targetAmountMinor"])
      .default("createdAt"),

    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();

const listSavingsGoalAllocationsQuerySchema = z
  .object({
    page: z.coerce.number().int().positive().default(1),

    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(100)
      .default(20),

    operation: z.enum(["0", "1"]).optional(),

    startDate: z.coerce.date().optional(),

    endDate: z.coerce.date().optional(),
  })
  .strict()
  .refine(
    (data) =>
      !data.startDate ||
      !data.endDate ||
      data.startDate <= data.endDate,
    {
      message: "Start date cannot be after end date.",
      path: ["startDate"],
    }
  );

module.exports = {
  createSavingsGoalSchema,
  updateSavingsGoalSchema,
  savingsGoalIdParamSchema,
  savingsGoalAllocationSchema,
  listSavingsGoalsQuerySchema,
  listSavingsGoalAllocationsQuerySchema,
};
