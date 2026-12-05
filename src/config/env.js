
const requiredEnv = [
  "PORT",
  "CLIENT_URL",
  "MONGODB_URI",
  "JWT_ACCESS_SECRET",
  "JWT_REFRESH_SECRET",
];

const validateEnv = () => {
  const missing = requiredEnv.filter(
    (key) => !process.env[key]?.trim()
  );

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(", ")}`
    );
  }

  if (
    process.env.JWT_ACCESS_SECRET.length < 64 ||
    process.env.JWT_REFRESH_SECRET.length < 64
  ) {
    throw new Error("JWT secrets must contain at least 64 characters");
  }

  if (
    process.env.JWT_ACCESS_SECRET ===
    process.env.JWT_REFRESH_SECRET
  ) {
    throw new Error("Access and refresh secrets must be different");
  }
};

module.exports = { validateEnv };
