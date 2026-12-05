
const { z } = require("zod");

const exportTransactionsQuerySchema = z
  .object({
    type: z.enum(["0", "1", "2", "3"]).optional(),

    categoryId: z.coerce.number().int().positive().optional(),

    categorySource: z.enum(["0", "1"]).optional(),

    accountId: z.coerce
      .number()
      .int()
      .positive()
      .refine(Number.isSafeInteger)
      .optional(),

    startDate: z.coerce.date().optional(),

    endDate: z.coerce.date().optional(),

    minAmountMinor: z.coerce
      .number()
      .int()
      .nonnegative()
      .refine(Number.isSafeInteger)
      .optional(),

    maxAmountMinor: z.coerce
      .number()
      .int()
      .nonnegative()
      .refine(Number.isSafeInteger)
      .optional(),

    search: z.string().trim().max(100).optional(),

    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/)
      .optional(),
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
  )
  .refine(
    (data) =>
      data.minAmountMinor === undefined ||
      data.maxAmountMinor === undefined ||
      data.minAmountMinor <= data.maxAmountMinor,
    {
      message: "Minimum amount cannot exceed maximum amount.",
      path: ["minAmountMinor"],
    }
  );

module.exports = {
  exportTransactionsQuerySchema,
};
