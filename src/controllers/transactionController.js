
const transactionService = require("../services/transactionService");

const createTransaction = async (req, res, next) => {
  try {
    const transaction = await transactionService.createTransaction(
      req.user.userId,
      req.validated.body
    );

    return res.status(201).json({
      success: true,
      message: "Transaction created successfully.",
      data: transaction,
    });
  } catch (error) {
    next(error);
  }
};

const listTransactions = async (req, res, next) => {
  try {
    const result = await transactionService.listTransactions(
      req.user.userId,
      req.validated.query
    );

    return res.status(200).json({
      success: true,
      data: result.transactions,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

const getTransaction = async (req, res, next) => {
  try {
    const transaction = await transactionService.getTransactionById(
      req.user.userId,
      req.validated.params.transactionId
    );

    return res.status(200).json({
      success: true,
      data: transaction,
    });
  } catch (error) {
    next(error);
  }
};

const deleteTransaction = async (req, res, next) => {
  try {
    const result = await transactionService.deleteTransaction(
      req.user.userId,
      req.validated.params.transactionId
    );

    return res.status(200).json({
      success: true,
      message: "Transaction deleted successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
const updateTransaction = async (req, res, next) => {
  try {
    const transaction = await transactionService.updateTransaction(
      req.user.userId,
      req.validated.params.transactionId,
      req.validated.body
    );

    return res.status(200).json({
      success: true,
      message: "Transaction updated successfully.",
      data: transaction,
    });
  } catch (error) {
    next(error);
  }
};
module.exports = {
  createTransaction,
  listTransactions,
  getTransaction,
  deleteTransaction,
  updateTransaction,
};
