
const authService = require("../services/authService");
const { refreshCookieOptions } = require("../utils/tokenUtils");

const setRefreshCookie = (res, token) => {
  res.cookie(
    "spendwise_refresh",
    token,
    refreshCookieOptions()
  );
};

const clearRefreshCookie = (res) => {
  res.clearCookie("spendwise_refresh", {
    ...refreshCookieOptions(),
    maxAge: undefined,
  });
};

const register = async (req, res, next) => {
  try {
    const result = await authService.register(req.validatedBody);

    setRefreshCookie(res, result.refreshToken);

    res.status(201).json({
      success: true,
      message: "Account created successfully",
      data: {
        user: result.user,
        accessToken: result.accessToken,
      },
    });
  } catch (error) {
    next(error);
  }
};

const login = async (req, res, next) => {
  try {
    const result = await authService.login(req.validatedBody);

    setRefreshCookie(res, result.refreshToken);

    res.status(200).json({
      success: true,
      message: "Login successful",
      data: {
        user: result.user,
        accessToken: result.accessToken,
      },
    });
  } catch (error) {
    next(error);
  }
};

const refresh = async (req, res, next) => {
  try {
    const result = await authService.refresh(
      req.cookies?.spendwise_refresh
    );

    setRefreshCookie(res, result.refreshToken);

    res.status(200).json({
      success: true,
      message: "Token refreshed successfully",
      data: {
        user: result.user,
        accessToken: result.accessToken,
      },
    });
  } catch (error) {
    clearRefreshCookie(res);
    next(error);
  }
};

const logout = async (req, res, next) => {
  try {
    await authService.logout(
      req.auth.userId,
      req.auth.sessionId
    );

    clearRefreshCookie(res);

    res.status(200).json({
      success: true,
      message: "Logged out successfully",
    });
  } catch (error) {
    next(error);
  }
};

const getMe = async (req, res, next) => {
  try {
    const user = await authService.getCurrentUser(
      req.auth.userId
    );

    res.status(200).json({
      success: true,
      message: "User profile retrieved successfully",
      data: { user },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  register,
  login,
  refresh,
  logout,
  getMe,
};
