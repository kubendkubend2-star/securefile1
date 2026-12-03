const express = require("express");
const {
  uploadFile,
  getUserFiles,
  downloadFile,
  deleteFile,
  shareFile,
} = require("../controllers/fileController");
const { protect } = require("../middleware/authMiddleware");
const { handleFileUpload } = require("../middleware/uploadMiddleware");

const router = express.Router();

// All file management routes require authentication
router.use(protect);

router.post("/upload", handleFileUpload, uploadFile);
router.get("/", getUserFiles);
router.get("/:id/download", downloadFile);
router.delete("/:id", deleteFile);
router.post("/:id/share", shareFile);

module.exports = router;
