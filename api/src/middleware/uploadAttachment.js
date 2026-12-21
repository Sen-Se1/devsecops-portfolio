const multer = require("multer");
const ApiError = require("../utils/ApiError");

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "text/plain",
  "text/csv",
  "application/json",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(
        new ApiError(
          400,
          `Unsupported attachment type: ${file.mimetype}. Allowed types: PDF, TXT, CSV, JSON, JPEG, PNG, WEBP.`,
        ),
      );
    }

    return cb(null, true);
  },
});

/**
 * Parses an optional multipart/form-data attachment field ("attachment")
 * while letting standard application/json requests pass through untouched.
 */
function uploadAttachment(req, res, next) {
  if (!req.is("multipart/form-data")) {
    return next();
  }

  return upload.single("attachment")(req, res, (err) => {
    if (!err) {
      return next();
    }

    if (err instanceof multer.MulterError) {
      const status = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
      const message =
        err.code === "LIMIT_FILE_SIZE"
          ? "Attachment exceeds maximum allowed size of 5 MB"
          : err.message;

      return next(new ApiError(status, message));
    }

    return next(err);
  });
}

module.exports = uploadAttachment;
module.exports.MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_BYTES;
module.exports.ALLOWED_MIME_TYPES = ALLOWED_MIME_TYPES;

