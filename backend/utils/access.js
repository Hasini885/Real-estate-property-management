const Lease = require("../models/Lease");
const Property = require("../models/Property");
const User = require("../models/User");

// Properties the user may see: the ones they own, or the ones they lease.
exports.visiblePropertyIds = (user) =>
  user.role === "tenant"
    ? Lease.distinct("property", { tenant: user.id })
    : Property.distinct("_id", { owner: user.id });

// Filter for leases and payments: a tenant sees their own, an owner sees
// those on their properties.
exports.recordFilter = async (user) =>
  user.role === "tenant"
    ? { tenant: user.id }
    : { property: { $in: await exports.visiblePropertyIds(user) } };

exports.findTenantByEmail = (email) =>
  User.findOne({ email: String(email).trim(), role: "tenant" });

// Which leases to include with a property. Tenants don't see each other's.
exports.leasesFor = (user) => ({
  path: "leases",
  match: user.role === "tenant" ? { tenant: user.id } : {},
  populate: { path: "tenant", select: "name email" },
});
