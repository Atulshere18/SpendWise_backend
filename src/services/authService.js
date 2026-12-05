
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");
const crypto = require("crypto");

const User = require("../models/User");
const { getNextSequence } = require("./counterService");

const {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  hashToken,
} = require("../utils/tokenUtils");

const createError = (message, status = 400) => {
  const error = new Error(message);
  error.status = status;
  return error;
};

const getSafeUser = (user) => ({
  userId: user.userId,
  name: user.name,
  email: user.email,
  baseCurrency: user.baseCurrency,
  timezone: user.timezone,
  preferences: user.preferences,
  createdAt: user.createdAt,
});

const createTokenPair = (user, sessionId) => ({
  accessToken: generateAccessToken(user, sessionId),
  refreshToken: generateRefreshToken(user, sessionId),
});

const register = async ({ name, email, password }) => {
  const normalizedEmail = email.toLowerCase().trim();

  const existingUser = await User.exists({
    email: normalizedEmail,
  });

  if (existingUser) {
    throw createError("An account with this email already exists", 409);
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const sessionId = crypto.randomUUID();

  const mongoSession = await mongoose.startSession();

  let user;

  try {
    await mongoSession.withTransaction(async () => {
      const userId = await getNextSequence("users", mongoSession);

      const [createdUser] = await User.create(
        [
          {
            userId,
            name,
            email: normalizedEmail,
            passwordHash,
            sessions: [],
          },
        ],
        { session: mongoSession }
      );

      user = createdUser;
    });
  } catch (error) {
    if (error.code === 11000) {
      throw createError("An account with this email already exists", 409);
    }
    throw error;
  } finally {
    await mongoSession.endSession();
  }

  const refreshToken = generateRefreshToken(user, sessionId);

  user.sessions.push({
    sessionId,
    refreshTokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });

  await user.save();

  return {
    user: getSafeUser(user),
    ...createTokenPair(user, sessionId),
  };
};

const login = async ({ email, password }) => {
  const user = await User.findOne({
    email: email.toLowerCase().trim(),
  }).select("+passwordHash +sessions");

  if (!user) {
    throw createError("Invalid email or password", 401);
  }

  const passwordMatches = await bcrypt.compare(
    password,
    user.passwordHash
  );

  if (!passwordMatches) {
    throw createError("Invalid email or password", 401);
  }

  const sessionId = crypto.randomUUID();
  const refreshToken = generateRefreshToken(user, sessionId);

  user.sessions.push({
    sessionId,
    refreshTokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });

  await user.save();

  return {
    user: getSafeUser(user),
    ...createTokenPair(user, sessionId),
  };
};


const refresh = async (token) => {
  if (!token) {
    throw createError("Refresh token is required", 401);
  }

  let payload;

  try {
    payload = verifyRefreshToken(token);
  } catch {
    throw createError("Invalid or expired refresh token", 401);
  }

  if (
    payload.type !== "refresh" ||
    !payload.sid ||
    !payload.userId ||
    !payload.sub
  ) {
    throw createError("Invalid refresh token", 401);
  }

  const refreshToken = generateRefreshToken(
    {
      _id: payload.sub,
      userId: payload.userId,
    },
    payload.sid
  );

  const oldHash = hashToken(token);
  const newHash = hashToken(refreshToken);

  const user = await User.findOneAndUpdate(
    {
      _id: payload.sub,
      userId: payload.userId,
      sessions: {
        $elemMatch: {
          sessionId: payload.sid,
          refreshTokenHash: oldHash,
          expiresAt: { $gt: new Date() },
        },
      },
    },
    {
      $set: {
        "sessions.$.refreshTokenHash": newHash,
        "sessions.$.lastUsedAt": new Date(),
      },
    },
    { new: true }
  );

  if (!user) {
    throw createError(
      "Refresh token has already been used or revoked",
      401
    );
  }

  return {
    user: getSafeUser(user),
    accessToken: generateAccessToken(user, payload.sid),
    refreshToken,
  };
};


const logout = async (userId, sessionId) => {
  await User.updateOne(
    { userId },
    {
      $pull: {
        sessions: { sessionId },
      },
    }
  );

  return true;
};

const getCurrentUser = async (userId) => {
  const user = await User.findOne({ userId });

  if (!user) {
    throw createError("User not found", 404);
  }

  return getSafeUser(user);
};

module.exports = {
  register,
  login,
  refresh,
  logout,
  getCurrentUser,
};
