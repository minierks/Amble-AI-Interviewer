const { verifyToken } = require("../utils/jwt");

/**
 * JWT Authentication Middleware
 * Protects routes that require a logged-in user.
 * Expects: Authorization: Bearer <token>
 */
const authenticate = ({ allowUnverified }) => (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Not authorized. No token provided.",
      });
    }

    const token = authHeader.split(" ")[1];
    const decoded = verifyToken(token);

    // Attach the decoded user payload to req.user
    req.user = decoded;
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Not authorized. Token is invalid or expired.",
    });
  }

  // Tokens issued before email verification existed have no `verified` claim: treat as verified.
  if (req.user.verified === false && !allowUnverified) {
    return res.status(403).json({
      success: false,
      code: "EMAIL_NOT_VERIFIED",
      message: "Please verify your email address first. Check your inbox for the 6-digit code.",
    });
  }
  next();
};

const protect = authenticate({ allowUnverified: false });
/** For the few routes an unverified account may use (profile, verify, resend code). */
const protectAllowUnverified = authenticate({ allowUnverified: true });

/**
 * Role guard — use after `protect`.
 * Example: router.post("/", protect, requireRole("interviewer"), handler)
 */
const requireRole = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: "Your account type cannot perform this action.",
    });
  }
  next();
};

module.exports = { protect, protectAllowUnverified, requireRole };
