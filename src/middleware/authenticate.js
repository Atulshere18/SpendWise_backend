const User = require("../models/User");
const { verifyAccessToken } = require("../utils/tokenUtils");

const authenticate = async (req, res, next) => {
  const authorization = req.headers.authorization;

  if (!authorization || !authorization.startsWith("Bearer ")) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  try {
    const token = authorization.slice(7);
    const payload = verifyAccessToken(token);

    if (
      payload.type !== "access" ||
      !payload.userId ||
      !payload.sid ||
      !payload.sub
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid access token",
      });
    }

    const activeSession = await User.exists({
      _id: payload.sub,
      userId: payload.userId,
      sessions: {
        $elemMatch: {
          sessionId: payload.sid,
          expiresAt: { $gt: new Date() },
        },
      },
    });

    if (!activeSession) {
      return res.status(401).json({
        success: false,
        message: "Session expired or revoked",
      });
    }

    // Keep both names available: the dashboard uses req.auth, while the
    // finance module controllers use req.user. Both are derived from the
    // same verified token and active database session.
    req.auth = {
      userId: payload.userId,
      mongoUserId: payload.sub,
      sessionId: payload.sid,
    };

    req.user = {
      userId: payload.userId,
      mongoUserId: payload.sub,
      sessionId: payload.sid,
    };

    return next();
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(401).json({
      success: false,
      message: "Invalid or expired access token",
    });
  }
};

module.exports = authenticate;
