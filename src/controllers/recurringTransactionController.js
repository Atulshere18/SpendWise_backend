
const recurringTransactionService = require("../services/recurringTransactionService");
const { RECURRING_STATUS } = require("../constants/codes");

const createRecurringTransaction = async (req, res, next) => {
  try {
    const result =
      await recurringTransactionService.createRecurringTransaction(
        req.user.userId,
        req.validated.body
      );

    return res.status(201).json({
      success: true,
      message: "Recurring transaction created successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const listRecurringTransactions = async (req, res, next) => {
  try {
    const result =
      await recurringTransactionService.listRecurringTransactions(
        req.user.userId,
        req.validated.query
      );

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getRecurringTransaction = async (req, res, next) => {
  try {
    const result =
      await recurringTransactionService.getRecurringTransactionById(
        req.user.userId,
        req.validated.params.recurringTransactionId
      );

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const updateRecurringTransaction = async (req, res, next) => {
  try {
    const result =
      await recurringTransactionService.updateRecurringTransaction(
        req.user.userId,
        req.validated.params.recurringTransactionId,
        req.validated.body
      );

    return res.status(200).json({
      success: true,
      message: "Recurring transaction updated successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const pauseRecurringTransaction = async (req, res, next) => {
  try {
    const result =
      await recurringTransactionService.pauseRecurringTransaction(
        req.user.userId,
        req.validated.params.recurringTransactionId
      );

    return res.status(200).json({
      success: true,
      message: "Recurring transaction paused successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const resumeRecurringTransaction = async (req, res, next) => {
  try {
    const result =
      await recurringTransactionService.resumeRecurringTransaction(
        req.user.userId,
        req.validated.params.recurringTransactionId
      );

    return res.status(200).json({
      success: true,
      message: "Recurring transaction resumed successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const cancelRecurringTransaction = async (req, res, next) => {
  try {
    const result =
      await recurringTransactionService.cancelRecurringTransaction(
        req.user.userId,
        req.validated.params.recurringTransactionId
      );

    return res.status(200).json({
      success: true,
      message: "Recurring transaction cancelled successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createRecurringTransaction,
  listRecurringTransactions,
  getRecurringTransaction,
  updateRecurringTransaction,
  pauseRecurringTransaction,
  resumeRecurringTransaction,
  cancelRecurringTransaction,
};
