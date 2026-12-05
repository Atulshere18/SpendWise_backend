
const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authenticate");
const validate = require("../middleware/validate");
const budgetController = require("../controllers/budgetController");

const {
  createBudgetSchema,
  updateBudgetSchema,
  budgetIdParamSchema,
  listBudgetsQuerySchema,
} = require("../validators/budgetValidator");

router.use(authenticate);

// List budgets for a month
router.get(
  "/",
  validate({ query: listBudgetsQuerySchema }),
  budgetController.listBudgets
);

// Create budget
router.post(
  "/",
  validate({ body: createBudgetSchema }),
  budgetController.createBudget
);

// Get individual budget
router.get(
  "/:budgetId",
  validate({ params: budgetIdParamSchema }),
  budgetController.getBudget
);

// Update budget
router.patch(
  "/:budgetId",
  validate({
    params: budgetIdParamSchema,
    body: updateBudgetSchema,
  }),
  budgetController.updateBudget
);

// Soft-delete budget
router.delete(
  "/:budgetId",
  validate({ params: budgetIdParamSchema }),
  budgetController.deleteBudget
);

module.exports = router;
