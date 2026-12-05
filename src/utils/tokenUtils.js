
const jwt = require("jsonwebtoken");
const crypto = require("crypto");

const ACCESS_TOKEN_EXPIRY = "15m";
const REFRESH_TOKEN_EXPIRY = "7d";

const generateAccessToken = (user, sessionId) => {
  return jwt.sign(
    {
      userId: user.userId,
      sid: sessionId,
      type: "access",
    },
    process.env.JWT_ACCESS_SECRET,
    {
      subject: user._id.toString(),
      expiresIn: ACCESS_TOKEN_EXPIRY,
      algorithm: "HS256",
      issuer: "spendwise-api",
      audience: "spendwise-client",
    }
  );
};

const generateRefreshToken = (user, sessionId) => {
  return jwt.sign(
    {
      userId: user.userId,
      sid: sessionId,
      type: "refresh",
    },
    process.env.JWT_REFRESH_SECRET,
    {
      subject: user._id.toString(),
      expiresIn: REFRESH_TOKEN_EXPIRY,
      algorithm: "HS256",
      issuer: "spendwise-api",
      audience: "spendwise-client",
    }
  );
};

const verifyAccessToken = (token) => {
  return jwt.verify(token, process.env.JWT_ACCESS_SECRET, {
    algorithms: ["HS256"],
    issuer: "spendwise-api",
    audience: "spendwise-client",
  });
};

const verifyRefreshToken = (token) => {
  return jwt.verify(token, process.env.JWT_REFRESH_SECRET, {
    algorithms: ["HS256"],
    issuer: "spendwise-api",
    audience: "spendwise-client",
  });
};

const hashToken = (token) => {
  return crypto.createHash("sha256").update(token).digest("hex");
};

const refreshCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
  path: "/api/v1/auth",
  maxAge: 7 * 24 * 60 * 60 * 1000,
});

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  hashToken,
  refreshCookieOptions,
};
