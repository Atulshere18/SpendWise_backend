
const { z } = require("zod");

const currencySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "Currency must be a valid 3-letter code.");

const analyticsQuerySchema = z
  .object({
    period: z
      .enum(["week", "month", "3months", "year"])
      .default("month"),

    currency: currencySchema.optional(),

    // Optional date override for custom reporting.
    startDate: z.coerce.date().optional(),

    endDate: z.coerce.date().optional(),
  })
  .strict()
  .refine(
    (data) =>
      (!data.startDate && !data.endDate) ||
      (data.startDate && data.endDate),
    {
      message: "Both startDate and endDate must be provided together.",
      path: ["startDate"],
    }
  )
  .refine(
    (data) =>
      !data.startDate ||
      !data.endDate ||
      data.startDate <= data.endDate,
    {
      message: "startDate cannot be after endDate.",
      path: ["startDate"],
    }
  );

module.exports = {
  analyticsQuerySchema,
};
