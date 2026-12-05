
const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authenticate");
const validate = require("../middleware/validate");

const controller = require("../controllers/recurringTransactionController");

const {
  createRecurringTransactionSchema,
  updateRecurringTransactionSchema,
  recurringTransactionIdParamSchema,
  listRecurringTransactionsQuerySchema,
} = require("../validators/recurringTransactionValidator");

router.use(authenticate);

// List recurring transactions
router.get(
  "/",
  validate({ query: listRecurringTransactionsQuerySchema }),
  controller.listRecurringTransactions
);

// Create recurring transaction
router.post(
  "/",
  validate({ body: createRecurringTransactionSchema }),
  controller.createRecurringTransaction
);

// Get one recurring transaction
router.get(
  "/:recurringTransactionId",
  validate({ params: recurringTransactionIdParamSchema }),
  controller.getRecurringTransaction
);

// Update recurring transaction
router.patch(
  "/:recurringTransactionId",
  validate({
    params: recurringTransactionIdParamSchema,
    body: updateRecurringTransactionSchema,
  }),
  controller.updateRecurringTransaction
);

// Pause recurring transaction
router.patch(
  "/:recurringTransactionId/pause",
  validate({ params: recurringTransactionIdParamSchema }),
  controller.pauseRecurringTransaction
);

// Resume recurring transaction
router.patch(
  "/:recurringTransactionId/resume",
  validate({ params: recurringTransactionIdParamSchema }),
  controller.resumeRecurringTransaction
);

// Cancel recurring transaction
router.patch(
  "/:recurringTransactionId/cancel",
  validate({ params: recurringTransactionIdParamSchema }),
  controller.cancelRecurringTransaction
);

module.exports = router;
