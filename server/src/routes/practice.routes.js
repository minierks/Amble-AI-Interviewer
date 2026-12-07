const express = require("express");
const multer = require("multer");
const { protect, requireRole } = require("../middleware/auth.middleware");
const practice = require("../services/practice/practice.service");
const env = require("../config/env");

const router = express.Router();

// Spoken answers are small; keep them in memory and never write them to /uploads.
const answerUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.PRACTICE_AUDIO_MAX_BYTES },
  fileFilter: (req, file, cb) => {
    const mime = (file.mimetype || "").split(";")[0].trim().toLowerCase();
    if (["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/wav"].includes(mime)) cb(null, true);
    else cb(Object.assign(new Error(`Unsupported audio format: ${mime}`), { statusCode: 400 }), false);
  },
});

const handle = (fn) => async (req, res, next) => {
  try {
    res.status(200).json({ success: true, data: await fn(req) });
  } catch (err) {
    next(err);
  }
};

router.use(protect, requireRole("candidate"));

// Start a new AI mock interview → returns the session and the AI's first question
router.post("/", handle((req) => practice.createSession(req.user, req.body)));
// Resume / view a session (conversation so far)
router.get("/:id", handle((req) => practice.getSession(req.params.id, req.user.id)));
// Speech-to-text for one recorded answer (not saved until submitted)
router.post("/:id/transcribe", answerUpload.single("audio"), handle((req) =>
  practice.transcribeAnswer(req.params.id, req.user.id, req.file)
));
// Submit the (reviewed) answer text → returns the AI's next turn
router.post("/:id/answer", handle((req) => practice.submitAnswer(req.params.id, req.user.id, req.body.text)));
// End the session and generate the report
router.post("/:id/finish", handle((req) => practice.finishSession(req.params.id, req.user.id)));

module.exports = router;
