
const savingsGoalService = require("../services/savingsGoalService");

const getUserId = (req) => req.user.userId;

const createSavingsGoal = async (req, res, next) => {
  try {
    const goal = await savingsGoalService.createSavingsGoal(
      getUserId(req),
      req.validated.body
    );

    return res.status(201).json({
      success: true,
      message: "Savings goal created successfully.",
      data: goal,
    });
  } catch (error) {
    next(error);
  }
};

const listSavingsGoals = async (req, res, next) => {
  try {
    const result = await savingsGoalService.listSavingsGoals(
      getUserId(req),
      req.validated.query
    );

    return res.status(200).json({
      success: true,
      message: "Savings goals fetched successfully.",
      data: result.goals,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

const getSavingsGoal = async (req, res, next) => {
  try {
    const goal = await savingsGoalService.getSavingsGoal(
      getUserId(req),
      req.validated.params.goalId
    );

    return res.status(200).json({
      success: true,
      message: "Savings goal fetched successfully.",
      data: goal,
    });
  } catch (error) {
    next(error);
  }
};

const updateSavingsGoal = async (req, res, next) => {
  try {
    const goal = await savingsGoalService.updateSavingsGoal(
      getUserId(req),
      req.validated.params.goalId,
      req.validated.body
    );

    return res.status(200).json({
      success: true,
      message: "Savings goal updated successfully.",
      data: goal,
    });
  } catch (error) {
    next(error);
  }
};

const contributeToSavingsGoal = async (req, res, next) => {
  try {
    const result = await savingsGoalService.contributeToSavingsGoal(
      getUserId(req),
      req.validated.params.goalId,
      req.validated.body
    );

    return res.status(201).json({
      success: true,
      message: "Contribution recorded successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const withdrawFromSavingsGoal = async (req, res, next) => {
  try {
    const result = await savingsGoalService.withdrawFromSavingsGoal(
      getUserId(req),
      req.validated.params.goalId,
      req.validated.body
    );

    return res.status(201).json({
      success: true,
      message: "Withdrawal recorded successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const listSavingsGoalAllocations = async (req, res, next) => {
  try {
    const result =
      await savingsGoalService.listSavingsGoalAllocations(
        getUserId(req),
        req.validated.params.goalId,
        req.validated.query
      );

    return res.status(200).json({
      success: true,
      message: "Savings goal allocation history fetched successfully.",
      data: result.allocations,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

const archiveSavingsGoal = async (req, res, next) => {
  try {
    const goal = await savingsGoalService.archiveSavingsGoal(
      getUserId(req),
      req.validated.params.goalId
    );

    return res.status(200).json({
      success: true,
      message: "Savings goal archived successfully.",
      data: goal,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createSavingsGoal,
  listSavingsGoals,
  getSavingsGoal,
  updateSavingsGoal,
  contributeToSavingsGoal,
  withdrawFromSavingsGoal,
  listSavingsGoalAllocations,
  archiveSavingsGoal,
};
