const fs = require("fs");
const File = require("../models/File");
const { resolveSafeFilePath } = require("./fileController");

/**
 * GET /api/share/:token
 * Return public shared file details, or download the file when ?download=true.
 */
const getSharedFile = async (req, res, next) => {
  try {
    const { token } = req.params;

    const file = await File.findOne({
      shareToken: token,
      isShared: true,
    }).populate("user", "username");

    if (!file) {
      return res.status(404).json({
        message: "Shared file not found or link is no longer active.",
      });
    }

    const filePath = resolveSafeFilePath(file.storedName);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({
        message: "Shared file content is no longer available on the server.",
      });
    }

    // Download the file if requested with ?download=true
    if (req.query.download === "true") {
      file.downloadCount += 1;
      await file.save();
      return res.download(filePath, file.originalName);
    }

    res.json({
      file: {
        id: file._id,
        originalName: file.originalName,
        mimeType: file.mimeType,
        extension: file.extension,
        size: file.size,
        sharedAt: file.sharedAt,
        createdAt: file.createdAt,
        downloadCount: file.downloadCount,
        shareToken: file.shareToken,
        ownerName: file.user ? file.user.username : "Unknown",
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getSharedFile,
};
