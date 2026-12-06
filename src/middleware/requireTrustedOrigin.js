const { isAllowedOrigin } = require("../utils/originUtils");

const requireTrustedOrigin = (req, res, next) => {
  const origin = req.get("origin");

  // Preserve support for non-browser clients that do not send Origin.
  if (origin && !isAllowedOrigin(origin)) {
    return res.status(403).json({
      success: false,
      message: "Untrusted request origin",
    });
  }

  next();
};

module.exports = requireTrustedOrigin;
