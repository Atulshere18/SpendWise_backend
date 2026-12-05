
const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authenticate");
const validate = require("../middleware/validate");

const exportController = require("../controllers/exportController");

const {
  exportTransactionsQuerySchema,
} = require("../validators/exportValidator");

router.use(authenticate);

router.get(
  "/transactions",
  validate({ query: exportTransactionsQuerySchema }),
  exportController.exportTransactions
);

module.exports = router;
