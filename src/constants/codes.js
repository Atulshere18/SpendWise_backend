
const THEME = Object.freeze({
  LIGHT: 0,
  DARK: 1,
  SYSTEM: 2,
});

const CATEGORY_TYPE = Object.freeze({
  EXPENSE: 0,
  INCOME: 1,
});

const CATEGORY_SOURCE = Object.freeze({
  DEFAULT: 0,
  CUSTOM: 1,
});

const STATUS = Object.freeze({
  ACTIVE: 0,
  DELETED: 1,
});

const ACCOUNT_TYPE = Object.freeze({
  CASH: 0,
  BANK: 1,
  CREDIT_CARD: 2,
  WALLET: 3,
  SAVINGS: 4,
});

const ACCOUNT_CLASS = Object.freeze({
  ASSET: 0,
  LIABILITY: 1,
});

const ACCOUNT_STATUS = Object.freeze({
  ACTIVE: 0,
  INACTIVE: 1,
});

const CATEGORY_STATUS = Object.freeze({
  ACTIVE: 0,
  INACTIVE: 1,
});

const TRANSACTION_TYPE = Object.freeze({
  EXPENSE: 0,
  INCOME: 1,
  TRANSFER: 2,
  REFUND: 3,
});

const ATTACHMENT_STATUS = Object.freeze({
  AVAILABLE: 0,
  PROCESSING: 1,
  FAILED: 2,
  DELETED: 3,
});
const BUDGET_TYPE = Object.freeze({
  OVERALL: 0,
  CATEGORY: 1,
});
const RECURRENCE_FREQUENCY = Object.freeze({
  DAILY: 0,
  WEEKLY: 1,
  MONTHLY: 2,
  YEARLY: 3,
});

const RECURRING_STATUS = Object.freeze({
  ACTIVE: 0,
  PAUSED: 1,
  COMPLETED: 2,
  CANCELLED: 3,
});

module.exports = {
  THEME,
  CATEGORY_TYPE,
  CATEGORY_SOURCE,
  STATUS,
  ACCOUNT_TYPE,
  ACCOUNT_CLASS,
  ACCOUNT_STATUS,
  CATEGORY_STATUS,
  TRANSACTION_TYPE,
  ATTACHMENT_STATUS,
  BUDGET_TYPE,
  RECURRENCE_FREQUENCY,
RECURRING_STATUS
};
