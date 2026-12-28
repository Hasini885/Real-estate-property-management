const { validationResult } = require("express-validator");
const { isValidObjectId } = require("mongoose");

// Runs after express-validator rules: stops with the first problem found.
exports.validate = (req, res, next) => {
  const errors = validationResult(req);
  if (errors.isEmpty()) return next();
  return res
    .status(400)
    .json({ success: false, message: errors.array()[0].msg });
};

// A malformed id can't match anything, so it is a 404 and not a server error.
exports.validId = (req, res, next, id) => {
  if (isValidObjectId(id)) return next();
  return res.status(404).json({ success: false, message: "Not found" });
};
