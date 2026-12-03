const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");

const uploadsDir = path.join(__dirname, "..", "uploads");

// Ensure the local uploads folder exists
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Allowed file extensions and their corresponding MIME types
const ALLOWED_TYPES = {
  ".pdf": ["application/pdf"],
  ".docx": [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ],
  ".jpg": ["image/jpeg"],
  ".jpeg": ["image/jpeg"],
  ".png": ["image/png"],
  ".txt": ["text/plain"],
};

const maxFileSizeMb = Number(process.env.MAX_FILE_SIZE_MB) || 10;
const maxFileSizeBytes = maxFileSizeMb * 1024 * 1024;

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = `${crypto.randomUUID()}${ext}`;
    cb(null, safeName);
  },
});

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const allowedMimes = ALLOWED_TYPES[ext];

  if (!allowedMimes || !allowedMimes.includes(file.mimetype)) {
    const error = new Error(
      "Unsupported file type. Only PDF, DOCX, JPG, PNG, and TXT files are allowed."
    );
    error.statusCode = 400;
    return cb(error, false);
  }

  cb(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: maxFileSizeBytes,
  },
});

/**
 * Wrapper around multer single-file upload to return friendly error responses.
 */
const handleFileUpload = (req, res, next) => {
  upload.single("file")(req, res, (err) => {
    if (!err) {
      return next();
    }

    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({
          message: `File is too large. Maximum allowed size is ${maxFileSizeMb} MB.`,
        });
      }
      return res.status(400).json({ message: err.message });
    }

    return res.status(err.statusCode || 400).json({
      message: err.message || "File upload failed.",
    });
  });
};

module.exports = {
  handleFileUpload,
  uploadsDir,
  maxFileSizeMb,
};
