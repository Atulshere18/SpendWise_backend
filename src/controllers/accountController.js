
const accountService = require("../services/accountService");
const balanceService = require("../services/balanceService");
// POST /api/v1/accounts
const createAccount = async (req, res, next) => {
  try {
    const account = await accountService.createAccount(
      req.user.userId,
      req.validated.body
    );

    return res.status(201).json({
      success: true,
      message: "Account created successfully.",
      data: { account },
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/v1/accounts
const listAccounts = async (req, res, next) => {
  try {
    const accounts = await accountService.listAccounts(
      req.user.userId,
      req.validated.query
    );

    return res.status(200).json({
      success: true,
      message: "Accounts retrieved successfully.",
      data: {
        accounts,
        count: accounts.length,
      },
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/v1/accounts/:accountId
const getAccount = async (req, res, next) => {
  try {
    const account = await accountService.getAccountById(
      req.user.userId,
      req.validated.params.accountId
    );

    return res.status(200).json({
      success: true,
      message: "Account retrieved successfully.",
      data: { account },
    });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/v1/accounts/:accountId
const updateAccount = async (req, res, next) => {
  try {
    const account = await accountService.updateAccount(
      req.user.userId,
      req.validated.params.accountId,
      req.validated.body
    );

    return res.status(200).json({
      success: true,
      message: "Account updated successfully.",
      data: { account },
    });
  } catch (error) {
    next(error);
  }
};
const getAccountBalances = async (req, res, next) => {
  try {
    const result = await balanceService.getAccountBalances(
      req.user.userId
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
  createAccount,
  listAccounts,
  getAccount,
  updateAccount,
  getAccountBalances,
};
