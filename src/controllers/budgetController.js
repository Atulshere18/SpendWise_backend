
const budgetService = require("../services/budgetService");

const createBudget = async (req, res, next) => {
  try {
    const budget = await budgetService.createBudget(
      req.user.userId,
      req.validated.body
    );

    return res.status(201).json({
      success: true,
      message: "Budget created successfully.",
      data: budget,
    });
  } catch (error) {
    next(error);
  }
};

const listBudgets = async (req, res, next) => {
  try {
    const budgets = await budgetService.listBudgets(
      req.user.userId,
      req.validated.query
    );

    return res.status(200).json({
      success: true,
      data: budgets,
    });
  } catch (error) {
    next(error);
  }
};

const getBudget = async (req, res, next) => {
  try {
    const budget = await budgetService.getBudgetById(
      req.user.userId,
      req.validated.params.budgetId
    );

    return res.status(200).json({
      success: true,
      data: budget,
    });
  } catch (error) {
    next(error);
  }
};

const updateBudget = async (req, res, next) => {
  try {
    const budget = await budgetService.updateBudget(
      req.user.userId,
      req.validated.params.budgetId,
      req.validated.body
    );

    return res.status(200).json({
      success: true,
      message: "Budget updated successfully.",
      data: budget,
    });
  } catch (error) {
    next(error);
  }
};

const deleteBudget = async (req, res, next) => {
  try {
    const result = await budgetService.deleteBudget(
      req.user.userId,
      req.validated.params.budgetId
    );

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createBudget,
  listBudgets,
  getBudget,
  updateBudget,
  deleteBudget,
};
