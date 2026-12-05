
const express = require("express");

const router = express.Router();

const authController = require("../controllers/authController");
const authenticate = require("../middleware/authenticate");
const authRateLimiter = require("../middleware/authRateLimiter");
const requireTrustedOrigin = require("../middleware/requireTrustedOrigin");

const {
  registerSchema,
  loginSchema,
  validate,
} = require("../validators/authValidator");

router.post(
  "/register",
  authRateLimiter,
  validate(registerSchema),
  authController.register
);

router.post(
  "/login",
  authRateLimiter,
  validate(loginSchema),
  authController.login
);

router.post(
  "/refresh",
  requireTrustedOrigin,
  authRateLimiter,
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
