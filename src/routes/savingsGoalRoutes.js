

const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authenticate");
const validate = require("../middleware/validate");

const savingsGoalController = require("../controllers/savingsGoalController");

const {
  createSavingsGoalSchema,
  updateSavingsGoalSchema,
  savingsGoalIdParamSchema,
  savingsGoalAllocationSchema,
  listSavingsGoalsQuerySchema,
  listSavingsGoalAllocationsQuerySchema,
} = require("../validators/savingsGoalValidator");

router.use(authenticate);

// List savings goals
router.get(
  "/",
  validate({ query: listSavingsGoalsQuerySchema }),
  savingsGoalController.listSavingsGoals
);

// Create savings goal
router.post(
  "/",
  validate({ body: createSavingsGoalSchema }),
  savingsGoalController.createSavingsGoal
);

// Get individual savings goal
router.get(
  "/:goalId",
  validate({ params: savingsGoalIdParamSchema }),
  savingsGoalController.getSavingsGoal
);

// Update savings goal
router.patch(
  "/:goalId",
  validate({
    params: savingsGoalIdParamSchema,
    body: updateSavingsGoalSchema,
  }),
  savingsGoalController.updateSavingsGoal
);

// Contribute to savings goal
router.post(
  "/:goalId/contributions",
  validate({
    params: savingsGoalIdParamSchema,
    body: savingsGoalAllocationSchema,
  }),
  savingsGoalController.contributeToSavingsGoal
);

// Withdraw from savings goal
router.post(
  "/:goalId/withdrawals",
  validate({
    params: savingsGoalIdParamSchema,
    body: savingsGoalAllocationSchema,
  }),
  savingsGoalController.withdrawFromSavingsGoal
);

// Get allocation history
router.get(
  "/:goalId/allocations",
  validate({
    params: savingsGoalIdParamSchema,
    query: listSavingsGoalAllocationsQuerySchema,
  }),
  savingsGoalController.listSavingsGoalAllocations
);

// Archive savings goal
router.patch(
  "/:goalId/archive",
  validate({ params: savingsGoalIdParamSchema }),
  savingsGoalController.archiveSavingsGoal
);

module.exports = router;
