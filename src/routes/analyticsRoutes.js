
const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authenticate");
const validate = require("../middleware/validate");

const analyticsController = require("../controllers/analyticsController");

const {
  analyticsQuerySchema,
} = require("../validators/analyticsValidator");

router.use(authenticate);

router.get(
  "/",
  validate({ query: analyticsQuerySchema }),
  analyticsController.getAnalytics
);

module.exports = router;
