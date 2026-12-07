const multer = require("multer");
const env = require("../config/env");

// Only accept PDF files
const fileFilter = (req, file, cb) => {
  if (file.mimetype === "application/pdf") {
    cb(null, true);
  } else {
    cb(new Error("Only PDF files are allowed"), false);
  }
};

const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter,
  limits: { fileSize: env.RESUME_UPLOAD_MAX_BYTES, files: 1 },
});

module.exports = upload;
