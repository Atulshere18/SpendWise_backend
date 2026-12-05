
const express = require("express");

const router = express.Router();

const authController = require("../controllers/authController");
const authenticate = require("../middleware/authenticate");
const requireTrustedOrigin = require("../middleware/requireTrustedOrigin");

const {
  loginRateLimiter,
  registerRateLimiter,
  refreshRateLimiter,
} = require("../middleware/authRateLimiter");

const {
  registerSchema,
  loginSchema,
  validate,
} = require("../validators/authValidator");

router.post(
  "/register",
  registerRateLimiter,
  validate(registerSchema),
  authController.register
);

router.post(
  "/login",
  loginRateLimiter,
  validate(loginSchema),
  authController.login
);

router.post(
  "/refresh",
  requireTrustedOrigin,
  refreshRateLimiter,
  authController.refresh
);

router.post(
  "/logout",
  authenticate,
  authController.logout
);

router.get(
  "/me",
  authenticate,
  authController.getMe
);

module.exports = router;
