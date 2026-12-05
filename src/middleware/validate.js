
const validate = (schemas) => {
  return (req, res, next) => {
    const validated = {};

    const sources = ["body", "params", "query"];

    for (const source of sources) {
      const schema = schemas[source];

      if (!schema) continue;

      const result = schema.safeParse(req[source]);

      if (!result.success) {
        const errors = result.error.issues.map((issue) => ({
          field: [source, ...issue.path].join("."),
          message: issue.message,
        }));

        return res.status(400).json({
          success: false,
          message: "Validation failed.",
          errors,
        });
      }

      validated[source] = result.data;
    }

    // Store validated and transformed values separately.
    // Controllers should use req.validated instead of raw req values.
    req.validated = validated;

    next();
  };
};

module.exports = validate;
