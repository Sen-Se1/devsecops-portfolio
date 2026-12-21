const contactSchema = require("../schemas/contactSchema");
const ApiError = require("../utils/ApiError");
const prisma = require("../db");
const flociService = require("../services/flociService");

async function submitContact(req, res, next) {
  const result = contactSchema.safeParse(req.body || {});

  if (!result.success) {
    const details = result.error.issues.map(({ path, message }) => ({
      field: path.join("."),
      message,
    }));

    return next(new ApiError(400, "Validation failed", details));
  }

  const { name, email, message } = result.data;

  let savedMessage;
  try {
    savedMessage = await prisma.contactMessage.create({
      data: {
        name,
        email,
        message,
      },
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
      },
    });
  } catch (err) {
    console.error(
      "[correlationId=%s] Failed to save contact message:",
      req.correlationId || "-",
      err,
    );
    return next(new ApiError(500, "Unable to save contact message"));
  }

  let flociResult;
  try {
    flociResult = await flociService.publishContactToFloci({
      contact: {
        ...savedMessage,
        id: savedMessage.id.toString(),
        message,
      },
      file: req.file,
    });
  } catch (err) {
    console.error(
      "[correlationId=%s] Failed to publish contact event to Floci:",
      req.correlationId || "-",
      err,
    );
    return next(new ApiError(502, "Unable to publish contact event to Floci"));
  }

  return res.status(201).json({
    success: true,
    message: "Contact message received successfully.",
    data: {
      ...savedMessage,
      id: savedMessage.id.toString(),
      floci: flociResult,
    },
  });
}

module.exports = { submitContact };
