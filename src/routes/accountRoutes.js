
const express = require("express");

const router = express.Router();

const authenticate = require("../middleware/authenticate");
const validate = require("../middleware/validate");

const accountController = require("../controllers/accountController");

const {
  createAccountSchema,
  updateAccountSchema,
  accountIdParamSchema,
  listAccountsQuerySchema,
} = require("../validators/accountValidator");

// Protect all account endpoints.
router.use(authenticate);

// GET /api/v1/accounts
router.get(
  "/",
  validate({ query: listAccountsQuerySchema }),
  accountController.listAccounts
);

// POST /api/v1/accounts
router.post(
  "/",
  validate({ body: createAccountSchema }),
  accountController.createAccount
);

// GET /api/v1/accounts/balances
router.get(
  "/balances",
  accountController.getAccountBalances
);

// GET /api/v1/accounts/:accountId
router.get(
  "/:accountId",
  validate({ params: accountIdParamSchema }),
  accountController.getAccount
);

// PATCH /api/v1/accounts/:accountId
router.patch(
  "/:accountId",
  validate({
    params: accountIdParamSchema,
    body: updateAccountSchema,
  }),
  accountController.updateAccount
);

module.exports = router;
