
const exportService = require("../services/exportService");

const exportTransactions = async (req, res, next) => {
  try {
    const result = await exportService.exportTransactionsCsv(
      req.user.userId,
      req.validated.query
    );

    const filename = `spendwise-transactions-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${filename}"`
    );
    res.setHeader("X-Export-Count", String(result.count));

    return res.status(200).send(result.csv);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  exportTransactions,
};
