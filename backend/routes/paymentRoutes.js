const express = require("express");
const { body } = require("express-validator");

const {
  addPayment,
  confirmPayment,
  getPayments,
  createOrder,
  verifyPayment,
} = require("../controllers/paymentController");

const authMiddleware = require("../middleware/authMiddleware");
const roleMiddleware = require("../middleware/roleMiddleware");
const { validate, validId } = require("../middleware/validate");

const router = express.Router();
router.param("id", validId);

const paymentRules = [
  body("propertyId").isMongoId().withMessage("Property ID required"),
  body("amount").isFloat({ gt: 0 }).withMessage("Invalid amount").toFloat(),
];

// Pay online through Razorpay (tenant)
router.post(
  "/create-order",
  authMiddleware,
  roleMiddleware("tenant"),
  paymentRules,
  validate,
  createOrder,
);

router.post(
  "/verify",
  authMiddleware,
  roleMiddleware("tenant"),
  ["order_id", "payment_id", "signature"].map((field) =>
    body(field).isString().notEmpty().withMessage(`${field} required`),
  ),
  validate,
  verifyPayment,
);

// Record a cash or bank payment (tenant)
router.post(
  "/",
  authMiddleware,
  roleMiddleware("tenant"),
  paymentRules,
  validate,
  addPayment,
);

// Confirm a pending payment (owner)
router.put(
  "/:id/confirm",
  authMiddleware,
  roleMiddleware("owner"),
  confirmPayment,
);

// Your own payments (tenant) or payments on your properties (owner)
router.get("/", authMiddleware, getPayments);

module.exports = router;
