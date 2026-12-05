
const dashboardService = require("../services/dashboardService");

const getDashboard = async (req, res, next) => {
  try {
    const dashboard = await dashboardService.getDashboard(
      req.user.userId
    );

    return res.status(200).json({
      success: true,
      data: dashboard,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getDashboard,
};
