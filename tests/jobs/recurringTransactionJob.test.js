
jest.mock("../../src/models/RecurringTransaction");
jest.mock("../../src/models/Transaction");

jest.mock("../../src/services/transactionService");
jest.mock("../../src/services/recurringTransactionService");

const RecurringTransaction = require("../../src/models/RecurringTransaction");
const Transaction = require("../../src/models/Transaction");

const transactionService = require("../../src/services/transactionService");
const recurringTransactionService = require("../../src/services/recurringTransactionService");

const {
  processDueRecurringTransactions,
} = require("../../src/jobs/recurringTransactionJob");

const {
  RECURRING_STATUS,
} = require("../../src/constants/codes");

const createSchedule = (overrides = {}) => ({
  _id: "mongo-schedule-id",
  recurringTransactionId: 101,
  userId: 1,
  transactionType: 0,
  amountMinor: 50000,
  currency: "INR",
  accountId: 10,
  categoryId: 1,
  categorySource: 0,
  note: "Monthly groceries",
  frequency: 2,
  interval: 1,
  timezone: "Asia/Kolkata",
  status: RECURRING_STATUS.ACTIVE,
  nextRunAt: new Date("2026-01-01T00:00:00.000Z"),
  endDate: null,
  generatedCount: 0,
  ...overrides,
});

const mockDueSchedules = (schedules) => {
  RecurringTransaction.find.mockReturnValue({
    sort: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    lean: jest.fn().mockResolvedValue(schedules),
  });
};

describe("Recurring Transaction Scheduler", () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockDueSchedules([]);

    transactionService.createTransaction.mockResolvedValue({
      transactionId: 501,
    });

    recurringTransactionService.calculateNextRunAt.mockReturnValue(
      new Date("2026-02-01T00:00:00.000Z")
    );
  });

  test("does not generate transactions when no schedules are due", async () => {
    const result = await processDueRecurringTransactions();

    expect(result).toEqual({
      schedulesFound: 0,
      occurrencesGeneratedOrRecovered: 0,
      errors: 0,
    });

    expect(transactionService.createTransaction).not.toHaveBeenCalled();
  });

  test("generates a transaction for a due schedule", async () => {
    const now = new Date();

    const schedule = createSchedule({
      nextRunAt: new Date(now.getTime() - 60_000),
    });

    const nextRunAt = new Date(now.getTime() + 86_400_000);

    mockDueSchedules([schedule]);

    RecurringTransaction.findOneAndUpdate.mockReturnValue({
      lean: jest.fn().mockResolvedValue({
        ...schedule,
        lastRunAt: schedule.nextRunAt,
        nextRunAt,
      }),
    });

    const result = await processDueRecurringTransactions();

    expect(transactionService.createTransaction).toHaveBeenCalledTimes(1);

    expect(transactionService.createTransaction).toHaveBeenCalledWith(
      schedule.userId,
      expect.objectContaining({
        type: schedule.transactionType,
        amountMinor: schedule.amountMinor,
        accountId: schedule.accountId,
        recurringTransactionId: schedule.recurringTransactionId,
        recurrenceOccurrenceAt: schedule.nextRunAt,
      })
    );

    expect(result.occurrencesGeneratedOrRecovered).toBe(1);
    expect(result.errors).toBe(0);
  });

  test("does not generate a transaction for a future schedule", async () => {
    const futureSchedule = createSchedule({
      nextRunAt: new Date(Date.now() + 86_400_000),
    });

    mockDueSchedules([]);

    const result = await processDueRecurringTransactions();

    expect(transactionService.createTransaction).not.toHaveBeenCalled();
    expect(result.schedulesFound).toBe(0);
  });

  test("catches up multiple overdue occurrences", async () => {
    const now = new Date();

    const firstOccurrence = new Date(now.getTime() - 172_800_000);
    const secondOccurrence = new Date(now.getTime() - 86_400_000);
    const futureOccurrence = new Date(now.getTime() + 86_400_000);

    const schedule = createSchedule({
      nextRunAt: firstOccurrence,
    });

    mockDueSchedules([schedule]);

    recurringTransactionService.calculateNextRunAt
      .mockReturnValueOnce(secondOccurrence)
      .mockReturnValueOnce(futureOccurrence);

    RecurringTransaction.findOneAndUpdate
      .mockReturnValueOnce({
        lean: jest.fn().mockResolvedValue({
          ...schedule,
          lastRunAt: firstOccurrence,
          nextRunAt: secondOccurrence,
        }),
      })
      .mockReturnValueOnce({
        lean: jest.fn().mockResolvedValue({
          ...schedule,
          lastRunAt: secondOccurrence,
          nextRunAt: futureOccurrence,
        }),
      });

    const result = await processDueRecurringTransactions();

    expect(transactionService.createTransaction).toHaveBeenCalledTimes(2);
    expect(result.occurrencesGeneratedOrRecovered).toBe(2);
    expect(result.errors).toBe(0);
  });

  test("marks a schedule completed when its next occurrence exceeds endDate", async () => {
    const now = new Date();

    const occurrenceAt = new Date(now.getTime() - 60_000);
    const endDate = new Date(now.getTime() + 60_000);
    const nextOccurrence = new Date(now.getTime() + 86_400_000);

    const schedule = createSchedule({
      nextRunAt: occurrenceAt,
      endDate,
    });

    mockDueSchedules([schedule]);

    recurringTransactionService.calculateNextRunAt.mockReturnValue(
      nextOccurrence
    );

    RecurringTransaction.findOneAndUpdate.mockReturnValue({
      lean: jest.fn().mockResolvedValue({
        ...schedule,
        status: RECURRING_STATUS.COMPLETED,
        lastRunAt: occurrenceAt,
        nextRunAt: occurrenceAt,
      }),
    });

    const result = await processDueRecurringTransactions();

    expect(transactionService.createTransaction).toHaveBeenCalledTimes(1);

    expect(RecurringTransaction.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        status: RECURRING_STATUS.ACTIVE,
        nextRunAt: occurrenceAt,
      }),
      expect.objectContaining({
        $set: expect.objectContaining({
          status: RECURRING_STATUS.COMPLETED,
        }),
      }),
      expect.any(Object)
    );

    expect(result.occurrencesGeneratedOrRecovered).toBe(1);
  });

  test("recovers an occurrence after a duplicate key error", async () => {
    const now = new Date();

    const schedule = createSchedule({
      nextRunAt: new Date(now.getTime() - 60_000),
    });

    mockDueSchedules([schedule]);

    transactionService.createTransaction.mockRejectedValue({
      code: 11000,
    });

    Transaction.findOne.mockReturnValue({
      lean: jest.fn().mockResolvedValue({
        transactionId: 501,
      }),
    });

    RecurringTransaction.findOneAndUpdate.mockReturnValue({
      lean: jest.fn().mockResolvedValue({
        ...schedule,
        nextRunAt: new Date(now.getTime() + 86_400_000),
      }),
    });

    const result = await processDueRecurringTransactions();

    expect(Transaction.findOne).toHaveBeenCalledWith({
      userId: schedule.userId,
      recurringTransactionId: schedule.recurringTransactionId,
      recurrenceOccurrenceAt: schedule.nextRunAt,
    });

    expect(result.occurrencesGeneratedOrRecovered).toBe(1);
    expect(result.errors).toBe(0);
  });
});
