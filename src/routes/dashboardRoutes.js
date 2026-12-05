
const express = require("express");

const router = express.Router();

const authenticate = require("../middleware/authenticate");
const dashboardController = require("../controllers/dashboardController");

router.use(authenticate);

router.get("/", dashboardController.getDashboard);

module.exports = router;
