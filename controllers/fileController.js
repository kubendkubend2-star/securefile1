const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const mongoose = require("mongoose");
const File = require("../models/File");
const { uploadsDir } = require("../middleware/uploadMiddleware");

/**
 * Resolve a stored filename inside the uploads folder safely.
 */
const resolveSafeFilePath = (storedName) => {
  const safeBaseName = path.basename(storedName);
  const fullPath = path.resolve(uploadsDir, safeBaseName);
  const resolvedUploadsDir = path.resolve(uploadsDir);

  if (!fullPath.startsWith(resolvedUploadsDir + path.sep)) {
    throw new Error("Invalid file path.");
  }

  return fullPath;
};

/**
 * Build the frontend share URL for a share token.
 */
const buildShareUrl = (shareToken) => {
  const clientUrl = (process.env.CLIENT_URL || "http://localhost:5173").replace(
    /\/+$/,
    ""
  );
  return `${clientUrl}/share/${shareToken}`;
};

/**
 * Format a File document for clean API responses.
 */
const formatFile = (file) => ({
  id: file._id,
  originalName: file.originalName,
  mimeType: file.mimeType,
  extension: file.extension,
  size: file.size,
  isShared: file.isShared,
  shareToken: file.shareToken || null,
  shareUrl: file.isShared && file.shareToken ? buildShareUrl(file.shareToken) : null,
  sharedAt: file.sharedAt,
  downloadCount: file.downloadCount,
  createdAt: file.createdAt,
});

/**
 * POST /api/files/upload
 * Upload a file and save its metadata in MongoDB.
 */
const uploadFile = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        message: "Please select a file to upload.",
      });
    }

    const extension = path.extname(req.file.originalname).toLowerCase();

    const savedFile = await File.create({
      user: req.user._id,
      originalName: req.file.originalname,
      storedName: req.file.filename,
      mimeType: req.file.mimetype,
      extension,
      size: req.file.size,
    });

    res.status(201).json({
      message: "File uploaded successfully.",
      file: formatFile(savedFile),
    });
  } catch (error) {
    // Clean up uploaded disk file if saving metadata fails
    if (req.file?.filename) {
      const uploadedPath = path.join(uploadsDir, req.file.filename);
      fs.unlink(uploadedPath, () => {});
    }
    next(error);
  }
};

/**
 * GET /api/files
 * List all files belonging to the logged-in user.
 */
const getUserFiles = async (req, res, next) => {
  try {
    const files = await File.find({ user: req.user._id }).sort({
      createdAt: -1,
    });

    const formattedFiles = files.map(formatFile);
    const totalFiles = formattedFiles.length;
    const sharedFiles = formattedFiles.filter((file) => file.isShared).length;
    const totalStorageBytes = formattedFiles.reduce(
      (sum, file) => sum + file.size,
      0
    );

    res.json({
      files: formattedFiles,
      stats: {
        totalFiles,
        sharedFiles,
        totalStorageBytes,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Find a file by ID and verify that it belongs to the logged-in user.
 */
const findOwnedFile = async (fileId, userId, res) => {
  if (!mongoose.Types.ObjectId.isValid(fileId)) {
    res.status(400).json({ message: "Invalid file ID." });
    return null;
  }

  const file = await File.findById(fileId);
  if (!file) {
    res.status(404).json({ message: "File not found." });
    return null;
  }

  if (file.user.toString() !== userId.toString()) {
    res.status(403).json({
      message: "Access denied. You can only access your own files.",
    });
    return null;
  }

  return file;
};

/**
 * GET /api/files/:id/download
 * Download a private file owned by the logged-in user.
 */
const downloadFile = async (req, res, next) => {
  try {
    const file = await findOwnedFile(req.params.id, req.user._id, res);
    if (!file) return;

    const filePath = resolveSafeFilePath(file.storedName);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({
        message: "File content could not be found on the server.",
      });
    }

    res.download(filePath, file.originalName);
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/files/:id
 * Delete a file from disk and remove its metadata from MongoDB.
 */
const deleteFile = async (req, res, next) => {
  try {
    const file = await findOwnedFile(req.params.id, req.user._id, res);
    if (!file) return;

    const filePath = resolveSafeFilePath(file.storedName);

    try {
      await fs.promises.unlink(filePath);
    } catch (unlinkError) {
      if (unlinkError.code !== "ENOENT") {
        throw unlinkError;
      }
    }

    await file.deleteOne();

    res.json({
      message: "File deleted successfully.",
      id: req.params.id,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/files/:id/share
 * Generate a unique sharing token and link for an owned file.
 */
const shareFile = async (req, res, next) => {
  try {
    const file = await findOwnedFile(req.params.id, req.user._id, res);
    if (!file) return;

    if (!file.shareToken) {
      file.shareToken = crypto.randomBytes(16).toString("hex");
    }

    if (!file.isShared) {
      file.isShared = true;
      file.sharedAt = new Date();
    }

    await file.save();

    const formatted = formatFile(file);

    res.json({
      message: "Share link generated successfully.",
      shareToken: formatted.shareToken,
      shareUrl: formatted.shareUrl,
      file: formatted,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  uploadFile,
  getUserFiles,
  downloadFile,
  deleteFile,
  shareFile,
  resolveSafeFilePath,
};
