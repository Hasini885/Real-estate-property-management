const fs = require("fs/promises");
const path = require("path");
const Lease = require("../models/Lease");
const Property = require("../models/Property");
const { uploadDir } = require("../middleware/upload");
const { findTenantByEmail, recordFilter } = require("../utils/access");

const withDetails = (query) =>
  query
    .populate("tenant", "name email role")
    .populate("property", "title location rent");

const notFound = (res, message = "Lease not found") =>
  res.status(404).json({ success: false, message });

// Finds a lease only if this user is its tenant or owns its property
const findVisibleLease = async (id, user) =>
  Lease.findOne({ $and: [{ _id: id }, await recordFilter(user)] });

// ➕ Create Lease (Owner of the property only)
exports.createLease = async (req, res) => {
  try {
    const { tenantEmail, propertyId, startDate, endDate } = req.body;

    const property = await Property.findOne({
      _id: propertyId,
      owner: req.user.id,
    });
    if (!property) return notFound(res, "Property not found");

    const tenant = await findTenantByEmail(tenantEmail);
    if (!tenant)
      return notFound(res, "No tenant is registered with that email");

    const lease = await Lease.create({
      tenant: tenant._id,
      property: property._id,
      startDate,
      endDate,
    });

    // link lease to property
    property.leases.push(lease._id);
    await property.save();

    return res.status(201).json({
      success: true,
      message: "Lease created",
      data: await withDetails(Lease.findById(lease._id)),
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// 📥 Get Leases
exports.getLeases = async (req, res) => {
  try {
    const leases = await withDetails(
      Lease.find(await recordFilter(req.user)).sort({ createdAt: -1 }),
    );

    return res.json({ success: true, count: leases.length, data: leases });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// Attach uploaded file to a Lease record
exports.uploadLease = async (req, res) => {
  // Don't keep a file that ends up attached to nothing
  const discard = () => fs.rm(req.file.path, { force: true });
  try {
    if (!req.file)
      return res
        .status(400)
        .json({ success: false, message: "No file uploaded" });

    const lease = await findVisibleLease(req.body.leaseId, req.user);
    if (!lease) {
      await discard();
      return notFound(res);
    }

    lease.document = req.file.filename;
    await lease.save();

    return res.json({
      success: true,
      message: "Lease document uploaded",
      data: await withDetails(Lease.findById(lease._id)),
    });
  } catch (err) {
    if (req.file) await discard();
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// Send the lease PDF, only to its tenant or the property's owner
exports.getLeaseDocument = async (req, res) => {
  try {
    const lease = await findVisibleLease(req.params.id, req.user);
    if (!lease?.document) return notFound(res, "Document not found");

    // basename: older records store "/uploads/<file>"
    return res.sendFile(
      path.basename(lease.document),
      { root: uploadDir, headers: { "Content-Type": "application/pdf" } },
      (err) => {
        if (err && !res.headersSent) notFound(res, "Document not found");
      },
    );
  } catch (err) {
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// Get lease by id
exports.getLeaseById = async (req, res) => {
  try {
    const lease = await findVisibleLease(req.params.id, req.user);
    if (!lease) return notFound(res);
    return res.json({
      success: true,
      data: await withDetails(Lease.findById(lease._id)),
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Server error" });
  }
};
