
const { z } = require("zod");
const { BUDGET_TYPE, CATEGORY_SOURCE } = require("../constants/codes");

const createBudgetSchema = z
  .object({
    budgetType: z
      .number()
      .int()
      .refine(
        (value) => Object.values(BUDGET_TYPE).includes(value),
        "Invalid budget type."
      ),

    categoryId: z.number().int().positive().optional(),

    categorySource: z
      .number()
      .int()
      .refine(
        (value) => Object.values(CATEGORY_SOURCE).includes(value),
        "Invalid category source."
      )
      .optional(),

    currency: z
      .string()
      .trim()
      .length(3)
      .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter uppercase code."),

    amountMinor: z
      .number()
      .int()
      .positive()
      .refine(Number.isSafeInteger, "Amount must be a safe integer."),

    periodYear: z
      .number()
      .int()
      .min(2000)
      .max(9999),

    periodMonth: z
      .number()
      .int()
      .min(1)
      .max(12),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.budgetType === BUDGET_TYPE.OVERALL) {
      if (
        data.categoryId !== undefined ||
        data.categorySource !== undefined
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["categoryId"],
          message: "Overall budgets cannot have a category.",
        });
      }
    }

    if (data.budgetType === BUDGET_TYPE.CATEGORY) {
      if (data.categoryId === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["categoryId"],
          message: "Category ID is required.",
        });
      }

      if (data.categorySource === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["categorySource"],
          message: "Category source is required.",
        });
      }
    }
  });

const updateBudgetSchema = z
  .object({
    amountMinor: z
      .number()
      .int()
      .positive()
      .refine(Number.isSafeInteger, "Amount must be a safe integer."),
  })
  .strict();

const budgetIdParamSchema = z
  .object({
    budgetId: z
      .string()
      .regex(/^[1-9]\d*$/, "Invalid budget ID.")
      .transform(Number)
      .refine(Number.isSafeInteger, "Invalid budget ID."),
  })
  .strict();

const listBudgetsQuerySchema = z
  .object({
    periodYear: z
      .string()
      .regex(/^\d{4}$/)
      .transform(Number)
      .optional(),

    periodMonth: z
      .string()
      .regex(/^(0?[1-9]|1[0-2])$/)
      .transform(Number)
      .optional(),

    currency: z
      .string()
      .trim()
      .length(3)
      .regex(/^[A-Za-z]{3}$/)
      .transform((value) => value.toUpperCase())
      .optional(),

    budgetType: z
      .string()
      .regex(/^[0-1]$/)
      .transform(Number)
      .optional(),
  })
  .strict();

module.exports = {
  createBudgetSchema,
  updateBudgetSchema,
  budgetIdParamSchema,
  listBudgetsQuerySchema,
};
