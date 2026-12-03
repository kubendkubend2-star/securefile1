const express = require("express");
const { getSharedFile } = require("../controllers/shareController");

const router = express.Router();

// Public route for viewing shared file details or downloading (?download=true)
router.get("/:token", getSharedFile);

module.exports = router;
