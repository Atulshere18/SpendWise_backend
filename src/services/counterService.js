
const Counter = require("../models/Counter");

const getNextSequence = async (sequenceName, session = null) => {
  const options = {
  returnDocument: "after",
  upsert: true,
  setDefaultsOnInsert: true,
};

  if (session) {
    options.session = session;
  }

  const counter = await Counter.findOneAndUpdate(
    { _id: sequenceName },
    { $inc: { sequenceValue: 1 } },
    options
  );

  return counter.sequenceValue;
};

module.exports = { getNextSequence };
