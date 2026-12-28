const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema(
  {
    tenant: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    property: { type: mongoose.Schema.Types.ObjectId, ref: "Property" },
    amount: { type: Number, required: true },
    paymentDate: { type: Date, default: Date.now },
    // Set for online payments. Unique, so one payment can't be recorded twice.
    razorpayPaymentId: { type: String, unique: true, sparse: true },
    status: { type: String, enum: ["paid", "pending"], default: "pending" },
  },
  { timestamps: true },
);

module.exports = mongoose.model("Payment", paymentSchema);
