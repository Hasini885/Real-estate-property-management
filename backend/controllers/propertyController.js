const Property = require("../models/Property");
const Lease = require("../models/Lease");
const {
  findTenantByEmail,
  leasesFor,
  visiblePropertyIds,
} = require("../utils/access");

// ➕ Add Property (Owner only)
exports.addProperty = async (req, res) => {
  try {
    const { title, location, rent } = req.body;
    const property = await Property.create({
      title,
      location,
      rent,
      owner: req.user.id,
    });

    const populated = await Property.findById(property._id)
      .populate("owner", "name email")
      .populate(leasesFor(req.user));

    return res
      .status(201)
      .json({ success: true, message: "Property created", data: populated });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// 📥 Get the properties this user owns or leases
exports.getProperties = async (req, res) => {
  try {
    const properties = await Property.find({
      _id: { $in: await visiblePropertyIds(req.user) },
    })
      .populate("owner", "name email")
      .populate(leasesFor(req.user));

    return res.json({
      success: true,
      count: properties.length,
      data: properties,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// ✏️ Update Property
exports.updateProperty = async (req, res) => {
  try {
    const property = await Property.findById(req.params.id);

    if (!property)
      return res
        .status(404)
        .json({ success: false, message: "Property not found" });

    // Only owner can update
    if (property.owner.toString() !== req.user.id)
      return res
        .status(403)
        .json({ success: false, message: "Not authorized" });

    // Only these fields: the owner and leases can't be changed from here
    for (const field of ["title", "location", "rent"])
      if (req.body[field] !== undefined) property[field] = req.body[field];
    await property.save();

    const populated = await Property.findById(property._id)
      .populate("owner", "name email")
      .populate(leasesFor(req.user));

    return res.json({
      success: true,
      message: "Property updated",
      data: populated,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// ❌ Delete Property
exports.deleteProperty = async (req, res) => {
  try {
    const property = await Property.findById(req.params.id);

    if (!property)
      return res
        .status(404)
        .json({ success: false, message: "Property not found" });

    if (property.owner.toString() !== req.user.id)
      return res
        .status(403)
        .json({ success: false, message: "Not authorized" });

    await property.deleteOne();

    return res.json({ success: true, message: "Property deleted" });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

exports.assignTenant = async (req, res) => {
  try {
    const { tenantEmail, leaseStart, leaseEnd } = req.body;

    const property = await Property.findById(req.params.id);
    if (!property)
      return res
        .status(404)
        .json({ success: false, message: "Property not found" });
    if (property.owner.toString() !== req.user.id)
      return res
        .status(403)
        .json({ success: false, message: "Not authorized" });

    const tenant = await findTenantByEmail(tenantEmail);
    if (!tenant)
      return res.status(404).json({
        success: false,
        message: "No tenant is registered with that email",
      });

    // Create a Lease and attach it to the property
    const lease = await Lease.create({
      tenant: tenant._id,
      property: property._id,
      startDate: leaseStart,
      endDate: leaseEnd,
    });
    property.leases.push(lease._id);
    await property.save();

    const populated = await Property.findById(property._id)
      .populate("owner", "name email")
      .populate(leasesFor(req.user));

    return res.json({
      success: true,
      message: "Tenant assigned and lease created",
      data: { property: populated, lease },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// Get property by id
exports.getPropertyById = async (req, res) => {
  try {
    const property = await Property.findOne({
      $and: [
        { _id: req.params.id },
        { _id: { $in: await visiblePropertyIds(req.user) } },
      ],
    })
      .populate("owner", "name email")
      .populate(leasesFor(req.user));

    if (!property)
      return res
        .status(404)
        .json({ success: false, message: "Property not found" });

    return res.json({ success: true, data: property });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Server error" });
  }
};
