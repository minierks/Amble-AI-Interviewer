const express = require("express");

const authController = require("../controllers/auth.controller");
const { protectAllowUnverified } = require("../middleware/auth.middleware");
const { loginLimiter, registerLimiter, createRateLimiter } = require("../middleware/rateLimit");
const validate = require("../middleware/validate");
const schemas = require("../validation/schemas");

// Extra guard on top of the per-code attempt limit.
const verifyLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 30,
    key: (req) => `${req.ip}|${req.user?.id}`,
    message: "Too many verification attempts. Please wait a few minutes.",
});

const router = express.Router();

/**
 * Register User
 */
router.post("/register", registerLimiter, validate(schemas.register), authController.registerUser);
router.post("/login",    loginLimiter, validate(schemas.login), authController.loginUser);

// These work before the email is verified (everything else needs a verified account).
router.get("/me",            protectAllowUnverified, authController.getMe);
router.post("/verify-email", protectAllowUnverified, verifyLimiter, validate(schemas.verifyEmail), authController.verifyEmail);
router.post("/resend-code",  protectAllowUnverified, authController.resendCode);

module.exports = router;