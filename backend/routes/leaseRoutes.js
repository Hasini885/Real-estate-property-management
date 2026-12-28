const express = require("express");
const { body } = require("express-validator");

const upload = require("../middleware/upload");
const authMiddleware = require("../middleware/authMiddleware");
const roleMiddleware = require("../middleware/roleMiddleware");
const { validate, validId } = require("../middleware/validate");
const {
  uploadLease,
  createLease,
  getLeases,
  getLeaseById,
  getLeaseDocument,
} = require("../controllers/leaseController");

const router = express.Router();
router.param("id", validId);

router.post(
  "/upload",
  authMiddleware,
  roleMiddleware("owner"),
  upload.single("file"),
  uploadLease,
);

// Create lease (owner)
router.post(
  "/",
  authMiddleware,
  roleMiddleware("owner"),
  [
    body("tenantEmail").isEmail().withMessage("Tenant email required"),
    body("propertyId").isMongoId().withMessage("Property ID required"),
    body("startDate").isISO8601().withMessage("Invalid start date"),
    body("endDate")
      .isISO8601()
      .withMessage("Invalid end date")
      .custom((end, { req }) => new Date(end) > new Date(req.body.startDate))
      .withMessage("End date must be after the start date"),
  ],
  validate,
  createLease,
);

// Your own leases (tenant) or leases on your properties (owner)
router.get("/", authMiddleware, getLeases);
router.get("/:id", authMiddleware, getLeaseById);
router.get("/:id/document", authMiddleware, getLeaseDocument);

module.exports = router;
