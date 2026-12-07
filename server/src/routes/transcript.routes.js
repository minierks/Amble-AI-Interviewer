const express = require("express");
const router = express.Router({ mergeParams: true }); // mergeParams: allows :id from parent

const transcriptController = require("../controllers/transcript.controller");
const { protect } = require("../middleware/auth.middleware");
const audioUpload = require("../middleware/audio.upload.middleware");
const interviewModel = require("../models/interview.model");
const audioModel = require("../models/audio.model");

const authorizeAudioUpload = async (req, res, next) => {
  try {
    const interview = await interviewModel.getInterviewById(req.params.id);
    if (!interview) return res.status(404).json({ success: false, message: "Interview not found." });
    if (interview.interviewer_id !== req.user.id) {
      return res.status(403).json({ success: false, message: "Access denied." });
    }
    if (interview.status !== "completed" && interview.status !== "live") {
      return res.status(409).json({
        success: false,
        message: "Audio can only be uploaded for completed or live interviews.",
      });
    }
    const existing = await audioModel.getAudioByInterviewId(req.params.id);
    const isLiveTranscriptPlaceholder = existing?.file_path === "live_stream_chunks";
    if (existing && existing.status === "completed" && !isLiveTranscriptPlaceholder) {
      return res.status(409).json({
        success: false,
        message: "Transcription already completed for this interview.",
      });
    }
    if (existing && existing.status === "processing") {
      return res.status(409).json({
        success: false,
        message: "Transcription is already in progress.",
      });
    }
    next();
  } catch (error) {
    next(error);
  }
};

// Audio upload
router.post("/audio", protect, authorizeAudioUpload, audioUpload.single("audio"), transcriptController.uploadAudio);

// Transcript retrieval
router.get("/transcript", protect, transcriptController.getTranscript);

// Retry failed transcription
router.post("/transcript/retry", protect, transcriptController.retryTranscript);

// Manual speaker assignment
router.post("/transcript/assign-speakers", protect, transcriptController.assignSpeakers);

module.exports = router;
