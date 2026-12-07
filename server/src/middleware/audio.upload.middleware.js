const path = require("path");
const multer = require("multer");
const { v4: uuidv4 } = require("uuid");
const env = require("../config/env");
const cloudinaryStorage = require("../services/storage/cloudinary.storage");

const AUDIO_DIR = path.join(env.UPLOAD_DIR, "audio");

const storage = cloudinaryStorage.cloudinaryConfigured
  ? cloudinaryStorage.createAudioMulterStorage()
  : multer.diskStorage({
    destination: (req, file, cb) => {
      require("fs").mkdir(AUDIO_DIR, { recursive: true }, (error) => cb(error, AUDIO_DIR));
    },
    filename: (req, file, cb) => {
      const mimeType = file.mimetype.split(";")[0].trim().toLowerCase();
      const mimeToExt = {
        "audio/webm": ".webm",
        "audio/ogg": ".ogg",
        "audio/mp4": ".mp4",
        "audio/mpeg": ".mp3",
        "audio/wav": ".wav",
      };
      cb(null, `interview-${uuidv4()}${mimeToExt[mimeType] || ".webm"}`);
    },
  });

const fileFilter = (req, file, cb) => {
  const allowed = ["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/wav"];
  const mimeType = file.mimetype.split(";")[0].trim().toLowerCase();
  if (allowed.includes(mimeType)) {
    cb(null, true);
  } else {
    cb(new Error(`Unsupported audio format: ${mimeType}. Allowed: webm, ogg, mp4, mpeg, wav`), false);
  }
};

const audioUpload = multer({
  storage,
  fileFilter,
  limits: { fileSize: env.AUDIO_UPLOAD_MAX_BYTES, files: 1 },
});

module.exports = audioUpload;
