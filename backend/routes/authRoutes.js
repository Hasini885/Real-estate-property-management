const express = require("express");
const { register, login } = require("../controllers/authController");
const { body } = require("express-validator");
const { validate } = require("../middleware/validate");
const router = express.Router();

router.post(
  "/register",
  [
    body("name").notEmpty().withMessage("Name required"),
    body("email").isEmail().withMessage("Valid email required"),
    body("password").isString().isLength({ min: 6 }).withMessage("Min 6 chars"),
    body("role")
      .optional()
      .isIn(["owner", "tenant"])
      .withMessage("Role must be owner or tenant"),
  ],
  register,
);

router.post(
  "/login",
  [
    body("email").isEmail().withMessage("Valid email required"),
    body("password").isString().notEmpty().withMessage("Password required"),
  ],
  validate,
  login,
);

module.exports = router;
