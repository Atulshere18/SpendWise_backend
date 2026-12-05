
const analyticsService = require("../services/analyticsService");

const getAnalytics = async (req, res, next) => {
  try {
    const result = await analyticsService.getAnalytics(
      req.user.userId,
      req.validated.query
    );

    return res.status(200).json({
      success: true,
      message: "Analytics fetched successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAnalytics,
};
