
require("dotenv").config();

const mongoose = require("mongoose");

const User = require("../src/models/User");
const Counter = require("../src/models/Counter");
const Account = require("../src/models/Account");
const Transaction = require("../src/models/Transaction");

const verifyModels = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    console.log("Connected to MongoDB:", mongoose.connection.name);

    // Ensure model indexes exist
  await User.init();
  await Counter.init();
  await Account.init();
  await Transaction.init();


    const userIndexes = await User.collection.indexes();
    const counterIndexes = await Counter.collection.indexes();

    console.log("\nUser model indexes:");
    console.table(
      userIndexes.map((index) => ({
        name: index.name,
        unique: index.unique || false,
      }))
    );

    console.log("\nCounter model indexes:");
    console.table(
      counterIndexes.map((index) => ({
        name: index.name,
        unique: index.unique || false,
      }))
    );
    const accountIndexes = await Account.collection.indexes();
    const accountfIndexes = await Transaction.collection.indexes();

console.log("\nAccount model indexes:");
console.table(
  accountIndexes.map((index) => ({
    name: index.name,
    unique: index.unique || false,
  }))
);
console.log("\Transaction model indexes:");
console.table(
  accountfIndexes.map((index) => ({
    name: index.name,
    unique: index.unique || false,
  }))
);

    console.log("\nModel verification successful.");
  } catch (error) {
    console.error("Model verification failed:", error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

verifyModels();
