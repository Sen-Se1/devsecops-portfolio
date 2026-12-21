const express = require("express");

const { submitContact } = require("../controllers/contactController");
const contactRateLimiter = require("../middleware/contactRateLimiter");
const uploadAttachment = require("../middleware/uploadAttachment");

const router = express.Router();

router.post("/contact", contactRateLimiter, uploadAttachment, submitContact);

module.exports = router;