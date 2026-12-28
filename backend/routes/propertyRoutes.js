const express = require("express");
const { body } = require("express-validator");

const {
  addProperty,
  getProperties,
  updateProperty,
  deleteProperty,
  assignTenant,
  getPropertyById,
} = require("../controllers/propertyController");

const authMiddleware = require("../middleware/authMiddleware");
const roleMiddleware = require("../middleware/roleMiddleware");

const { validate, validId } = require("../middleware/validate");

const router = express.Router();
router.param("id", validId);

router.post(
  "/",
  authMiddleware,
  roleMiddleware("owner"),
  [
    body("title").notEmpty().withMessage("Title is required"),
    body("location").notEmpty().withMessage("Location is required"),
    body("rent").isFloat({ min: 0 }).withMessage("Rent must be a number"),
  ],
  validate,
  addProperty,
);

// Properties you own (owner) or lease (tenant)
router.get("/", authMiddleware, getProperties);

// Get property by id
router.get("/:id", authMiddleware, getPropertyById);

router.put(
  "/assign/:id",
  authMiddleware,
  roleMiddleware("owner"),
  [
    body("tenantEmail").isEmail().withMessage("Tenant email required"),
    body("leaseStart").isISO8601().withMessage("Invalid start date"),
    body("leaseEnd")
      .isISO8601()
      .withMessage("Invalid end date")
      .custom((end, { req }) => new Date(end) > new Date(req.body.leaseStart))
      .withMessage("End date must be after the start date"),
  ],
  validate,
  assignTenant,
);

// Owner only
router.put(
  "/:id",
  authMiddleware,
  roleMiddleware("owner"),
  [
    body("title").optional().notEmpty().withMessage("Title is required"),
    body("location").optional().notEmpty().withMessage("Location is required"),
    body("rent")
      .optional()
      .isFloat({ min: 0 })
      .withMessage("Rent must be a number"),
  ],
  validate,
  updateProperty,
);
router.delete("/:id", authMiddleware, roleMiddleware("owner"), deleteProperty);

module.exports = router;
