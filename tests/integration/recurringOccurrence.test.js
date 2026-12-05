
const Transaction = require("../../src/models/Transaction");

const {
  connectTestDatabase,
  clearTestDatabase,
  disconnectTestDatabase,
} = require("../helpers/testDatabase");

const createOccurrence = (overrides = {}) => ({
  transactionId: 1001,
  userId: 1,
  type: 0,
  amountMinor: 50000,
  currency: "INR",
  categoryId: 1,
  categoryType: 0,
  categorySource: 0,
  postings: [
    {
      accountId: 10,
      accountClass: 0,
      currency: "INR",
      amountMinor: 50000,
      balanceDeltaMinor: -50000,
    },
  ],
  note: "Monthly groceries",
  date: new Date("2026-01-01T00:00:00.000Z"),
  recurringTransactionId: 101,
  recurrenceOccurrenceAt: new Date("2026-01-01T00:00:00.000Z"),
  status: 0,
  ...overrides,
});

describe("Recurring Occurrence Database Idempotency", () => {
  beforeAll(async () => {
    await connectTestDatabase();
    await Transaction.init();
  });

  beforeEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  test("creates a recurring occurrence successfully", async () => {
    const transaction = await Transaction.create(
      createOccurrence()
    );

    expect(transaction.transactionId).toBe(1001);
    expect(transaction.recurringTransactionId).toBe(101);
  });

  test("rejects a duplicate occurrence for the same schedule", async () => {
    await Transaction.create(createOccurrence());

    await expect(
      Transaction.create(
        createOccurrence({
          transactionId: 1002,
        })
      )
    ).rejects.toMatchObject({
      code: 11000,
    });
  });

  test("allows different occurrences for the same schedule", async () => {
    await Transaction.create(createOccurrence());

    const secondOccurrence = await Transaction.create(
      createOccurrence({
        transactionId: 1002,
        recurrenceOccurrenceAt: new Date(
          "2026-02-01T00:00:00.000Z"
        ),
      })
    );

    expect(secondOccurrence.transactionId).toBe(1002);
  });

  test("allows the same occurrence timestamp for different users", async () => {
    await Transaction.create(createOccurrence());

    const secondUserOccurrence = await Transaction.create(
      createOccurrence({
        transactionId: 1002,
        userId: 2,
      })
    );

    expect(secondUserOccurrence.userId).toBe(2);
  });

  test("allows normal transactions without recurring metadata", async () => {
    const transaction = await Transaction.create(
      createOccurrence({
        recurringTransactionId: undefined,
        recurrenceOccurrenceAt: undefined,
      })
    );

    expect(transaction.recurringTransactionId).toBeUndefined();
    expect(transaction.recurrenceOccurrenceAt).toBeUndefined();
  });
});
