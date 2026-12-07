const express = require("express");
const router = express.Router();

const interviewController = require("../controllers/interview.controller");
const { protect, requireRole } = require("../middleware/auth.middleware");
const upload = require("../middleware/upload.middleware");
const validate = require("../middleware/validate");
const schemas = require("../validation/schemas");

const interviewerOnly = [protect, requireRole("interviewer")];

// ─── Join link ────────────────────────────────────────────────────────
// Public preview of the interview behind a join link (shown before login).
router.get("/join/:token", interviewController.joinInterview);
// A logged-in student claims the interview so it is linked to their account.
router.post("/join/:token/claim", protect, requireRole("candidate"), interviewController.claimInterview);

// ─── Both roles (results are scoped to the logged-in user) ────────────
// Dashboard stats (must be before /:id to avoid clash)
router.get("/dashboard", protect, interviewController.getDashboard);
router.get("/",          protect, interviewController.getAllInterviews);

// ─── Interviewer only ─────────────────────────────────────────────────
router.post("/", ...interviewerOnly, validate(schemas.createInterview), interviewController.createInterview);
router.post("/:id/join-link/regenerate", ...interviewerOnly, interviewController.regenerateJoinLink);
router.post("/:id/invite", ...interviewerOnly, interviewController.resendInvite);

router.get("/:id",   protect, interviewController.getInterviewById);
router.put("/:id",    ...interviewerOnly, validate(schemas.updateInterview), interviewController.updateInterview);
router.delete("/:id", ...interviewerOnly, interviewController.deleteInterview);

// Resume upload / view (files are private — served only to the owning interviewer)
router.post("/:id/resume", ...interviewerOnly, upload.single("resume"), interviewController.uploadResume);
router.get("/:id/resume", ...interviewerOnly, interviewController.getResume);
router.get("/:id/resume/file", ...interviewerOnly, interviewController.downloadResumeFile);

// Session management
router.post("/:id/start",  ...interviewerOnly, interviewController.startInterview);
router.post("/:id/end",    ...interviewerOnly, interviewController.endInterview);
router.get("/:id/session", ...interviewerOnly, interviewController.getSession);

module.exports = router;
