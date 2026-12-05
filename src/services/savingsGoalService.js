
const mongoose = require("mongoose");

const SavingsGoal = require("../models/SavingsGoal");
const SavingsGoalAllocation = require("../models/SavingsGoalAllocation");
const Account = require("../models/Account");

const { getNextSequence } = require("./counterService");

const { ACCOUNT_STATUS } = require("../constants/codes");

const GOAL_STATUS = Object.freeze({
  ACTIVE: 0,
  COMPLETED: 1,
  ARCHIVED: 2,
});

const ALLOCATION_OPERATION = Object.freeze({
  CONTRIBUTION: 0,
  WITHDRAWAL: 1,
});

const createError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const isDuplicateKeyError = (error) => error?.code === 11000;

const getActiveAccount = async (userId, accountId, session) => {
  const account = await Account.findOne({
    userId,
    accountId,
    status: ACCOUNT_STATUS.ACTIVE,
  })
    .session(session)
    .lean();

  if (!account) {
    throw createError(404, "Active account not found.");
  }

  return account;
};

const getGoalOrThrow = async (userId, goalId, session = null) => {
  let query = SavingsGoal.findOne({ userId, goalId });

  if (session) {
    query = query.session(session);
  }

  const goal = await query;

  if (!goal) {
    throw createError(404, "Savings goal not found.");
  }

  return goal;
};

// CREATE GOAL
const createSavingsGoal = async (userId, input) => {
  try {
    let createdGoal;

    const session = await mongoose.startSession();

    try {
      await session.withTransaction(async () => {
        const goalId = await getNextSequence("savingsGoals", session);

        const goal = await SavingsGoal.create(
          [
            {
              goalId,
              userId,
              name: input.name,
              description: input.description || "",
              currency: input.currency,
              targetAmountMinor: input.targetAmountMinor,
              currentAmountMinor: 0,
              targetDate: input.targetDate || null,
              status: GOAL_STATUS.ACTIVE,
            },
          ],
          { session }
        );

        createdGoal = goal[0];
      });
    } finally {
      await session.endSession();
    }

    return createdGoal;
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw createError(409, "Savings goal already exists.");
    }

    throw error;
  }
};

// LIST GOALS
const listSavingsGoals = async (userId, filters = {}) => {
  const {
    status,
    currency,
    page = 1,
    limit = 20,
    sortBy = "createdAt",
    sortOrder = "desc",
  } = filters;

  const query = { userId };

  if (status !== undefined) {
    query.status = Number(status);
  }

  if (currency) {
    query.currency = currency;
  }

  const skip = (page - 1) * limit;

  const sort = {
    [sortBy]: sortOrder === "asc" ? 1 : -1,
  };

  const [goals, total] = await Promise.all([
    SavingsGoal.find(query)
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),

    SavingsGoal.countDocuments(query),
  ]);

  return {
    goals,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// GET SINGLE GOAL
const getSavingsGoal = async (userId, goalId) => {
  return getGoalOrThrow(userId, goalId);
};

// UPDATE GOAL
const updateSavingsGoal = async (userId, goalId, input) => {
  const session = await mongoose.startSession();

  try {
    let updatedGoal;

    await session.withTransaction(async () => {
      const goal = await getGoalOrThrow(userId, goalId, session);

      if (goal.status === GOAL_STATUS.ARCHIVED) {
        throw createError(400, "Archived goals cannot be updated.");
      }

      if (input.targetAmountMinor !== undefined) {
        if (input.targetAmountMinor < goal.currentAmountMinor) {
          throw createError(
            400,
            "Target amount cannot be less than the currently allocated amount."
          );
        }
      }

      const updates = { ...input };

      const newTarget =
        input.targetAmountMinor ?? goal.targetAmountMinor;

      updates.status =
        newTarget === goal.currentAmountMinor
          ? GOAL_STATUS.COMPLETED
          : GOAL_STATUS.ACTIVE;

      updatedGoal = await SavingsGoal.findOneAndUpdate(
        {
          userId,
          goalId,
          status: { $ne: GOAL_STATUS.ARCHIVED },
        },
        { $set: updates },
        {
          new: true,
          runValidators: true,
          session,
        }
      );

      if (!updatedGoal) {
        throw createError(404, "Savings goal not found.");
      }
    });

    return updatedGoal;
  } finally {
    await session.endSession();
  }
};

// CONTRIBUTION / WITHDRAWAL
const createAllocation = async (
  userId,
  goalId,
  input,
  operation
) => {
  if (
    ![
      ALLOCATION_OPERATION.CONTRIBUTION,
      ALLOCATION_OPERATION.WITHDRAWAL,
    ].includes(operation)
  ) {
    throw createError(400, "Invalid allocation operation.");
  }

  const session = await mongoose.startSession();

  try {
    let createdAllocation;
    let updatedGoal;

    await session.withTransaction(async () => {
      const goal = await getGoalOrThrow(userId, goalId, session);

      if (goal.status === GOAL_STATUS.ARCHIVED) {
        throw createError(
          400,
          "Archived goals cannot receive allocations."
        );
      }

      const account = await getActiveAccount(
        userId,
        input.accountId,
        session
      );

      if (account.currency !== goal.currency) {
        throw createError(
          400,
          "Account currency must match savings goal currency."
        );
      }

      let newAmount;

      if (operation === ALLOCATION_OPERATION.CONTRIBUTION) {
        if (goal.status !== GOAL_STATUS.ACTIVE) {
          throw createError(
            400,
            "Only active goals can receive contributions."
          );
        }

        if (
          input.amountMinor >
          goal.targetAmountMinor - goal.currentAmountMinor
        ) {
          throw createError(
            400,
            "Contribution exceeds the remaining goal amount."
          );
        }

        newAmount = goal.currentAmountMinor + input.amountMinor;
      } else {
        if (input.amountMinor > goal.currentAmountMinor) {
          throw createError(
            400,
            "Withdrawal exceeds the currently allocated amount."
          );
        }

        newAmount = goal.currentAmountMinor - input.amountMinor;
      }

      const newStatus =
        newAmount >= goal.targetAmountMinor
          ? GOAL_STATUS.COMPLETED
          : GOAL_STATUS.ACTIVE;

      updatedGoal = await SavingsGoal.findOneAndUpdate(
        {
          _id: goal._id,
          userId,
          currentAmountMinor: goal.currentAmountMinor,
          status: { $ne: GOAL_STATUS.ARCHIVED },
        },
        {
          $set: {
            currentAmountMinor: newAmount,
            status: newStatus,
          },
        },
        {
          new: true,
          runValidators: true,
          session,
        }
      );

      if (!updatedGoal) {
        throw createError(
          409,
          "Savings goal was modified concurrently. Please retry."
        );
      }

      const allocationId = await getNextSequence(
        "savingsGoalAllocations",
        session
      );

      const allocation = await SavingsGoalAllocation.create(
        [
          {
            allocationId,
            goalId,
            userId,
            accountId: input.accountId,
            operation,
            amountMinor: input.amountMinor,
            currency: goal.currency,
            note: input.note || "",
            date: input.date || new Date(),
          },
        ],
        { session }
      );

      createdAllocation = allocation[0];
    });

    return {
      goal: updatedGoal,
      allocation: createdAllocation,
    };
  } finally {
    await session.endSession();
  }
};

const contributeToSavingsGoal = async (userId, goalId, input) => {
  return createAllocation(
    userId,
    goalId,
    input,
    ALLOCATION_OPERATION.CONTRIBUTION
  );
};

const withdrawFromSavingsGoal = async (userId, goalId, input) => {
  return createAllocation(
    userId,
    goalId,
    input,
    ALLOCATION_OPERATION.WITHDRAWAL
  );
};

// ALLOCATION HISTORY
const listSavingsGoalAllocations = async (
  userId,
  goalId,
  filters = {}
) => {
  await getGoalOrThrow(userId, goalId);

  const {
    page = 1,
    limit = 20,
    operation,
    startDate,
    endDate,
  } = filters;

  const query = { userId, goalId };

  if (operation !== undefined) {
    query.operation = Number(operation);
  }

  if (startDate || endDate) {
    query.date = {};

    if (startDate) {
      query.date.$gte = startDate;
    }

    if (endDate) {
      query.date.$lte = endDate;
    }
  }

  const skip = (page - 1) * limit;

  const [allocations, total] = await Promise.all([
    SavingsGoalAllocation.find(query)
      .sort({ date: -1, allocationId: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    SavingsGoalAllocation.countDocuments(query),
  ]);

  return {
    allocations,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// ARCHIVE GOAL
const archiveSavingsGoal = async (userId, goalId) => {
  const goal = await SavingsGoal.findOneAndUpdate(
    {
      userId,
      goalId,
      status: { $ne: GOAL_STATUS.ARCHIVED },
    },
    {
      $set: { status: GOAL_STATUS.ARCHIVED },
    },
    {
      new: true,
      runValidators: true,
    }
  );

  if (!goal) {
    throw createError(404, "Active or completed savings goal not found.");
  }

  return goal;
};

module.exports = {
  GOAL_STATUS,
  ALLOCATION_OPERATION,
  createSavingsGoal,
  listSavingsGoals,
  getSavingsGoal,
  updateSavingsGoal,
  contributeToSavingsGoal,
  withdrawFromSavingsGoal,
  listSavingsGoalAllocations,
  archiveSavingsGoal,
};
