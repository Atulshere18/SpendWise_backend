
const mongoose = require("mongoose");

const {
  connectTestDatabase,
  clearTestDatabase,
  disconnectTestDatabase,
} = require("../helpers/testDatabase");

describe("MongoDB Test Database", () => {
  beforeAll(async () => {
    await connectTestDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  beforeEach(async () => {
    await clearTestDatabase();
  });

  test("connects successfully", () => {
    expect(mongoose.connection.readyState).toBe(1);
  });

  test("supports database writes and reads", async () => {
    const collection = mongoose.connection.collection("test_records");

    await collection.insertOne({
      name: "SpendWise Test",
    });

    const record = await collection.findOne({
      name: "SpendWise Test",
    });

    expect(record).not.toBeNull();
    expect(record.name).toBe("SpendWise Test");
  });

  test("clears collections between tests", async () => {
    const collection = mongoose.connection.collection("test_records");

    await collection.insertOne({
      name: "Temporary Record",
    });

    await clearTestDatabase();

    const count = await collection.countDocuments();

    expect(count).toBe(0);
  });
});
