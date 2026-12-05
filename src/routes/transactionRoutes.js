
const express = require("express");

const router = express.Router();

const authenticate = require("../middleware/authenticate");
const validate = require("../middleware/validate");
const updateTransactionSchema =require("../validators/transactionValidator")
const transactionController = require("../controllers/transactionController");

const {
  createTransactionSchema,
  transactionIdParamSchema,
  listTransactionsQuerySchema,
} = require("../validators/transactionValidator");

// All transaction routes require authentication.
router.use(authenticate);

// GET /api/v1/transactions
router.get(
  "/",
  validate({ query: listTransactionsQuerySchema }),
  transactionController.listTransactions
);

// POST /api/v1/transactions
router.post(
  "/",
  validate({ body: createTransactionSchema }),
  transactionController.createTransaction
);

// GET /api/v1/transactions/:transactionId
router.get(
  "/:transactionId",
validate({ params: transactionIdParamSchema }),
  transactionController.getTransaction
);
// PATCH /api/v1/transactions/:transactionId
router.patch(
  "/:transactionId",
  validate({
    params: transactionIdParamSchema,
    body: updateTransactionSchema,
  }),
  transactionController.updateTransaction
);
// DELETE /api/v1/transactions/:transactionId
router.delete(
  "/:transactionId",
  validate({ params: transactionIdParamSchema }),
  transactionController.deleteTransaction
);

module.exports = router;
