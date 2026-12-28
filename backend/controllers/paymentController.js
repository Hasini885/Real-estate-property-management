const crypto = require("crypto");
const Lease = require("../models/Lease");
const Payment = require("../models/Payment");
const { recordFilter } = require("../utils/access");
const razorpayClient = require("../utils/razorpay");

const withDetails = (query) =>
  query.populate("tenant", "name email").populate("property", "title location");

const hasLease = (tenant, property) => Lease.exists({ tenant, property });

const noLease = (res) =>
  res.status(403).json({
    success: false,
    message: "You don't have a lease on this property",
  });

const notConfigured = (res) =>
  res
    .status(503)
    .json({ success: false, message: "Online payments are not set up" });

// ➕ Record a cash or bank payment (Tenant only)
// Always pending: the owner confirms it once the money arrives.
exports.addPayment = async (req, res) => {
  try {
    const { propertyId, amount } = req.body;
    if (!(await hasLease(req.user.id, propertyId))) return noLease(res);

    const payment = await Payment.create({
      tenant: req.user.id,
      property: propertyId,
      amount,
      status: "pending",
    });

    return res.status(201).json({
      success: true,
      message: "Payment added",
      data: await withDetails(Payment.findById(payment._id)),
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// ✅ Confirm a pending payment (Owner of the property only)
exports.confirmPayment = async (req, res) => {
  try {
    const payment = await withDetails(
      Payment.findOneAndUpdate(
        { _id: req.params.id, ...(await recordFilter(req.user)) },
        { status: "paid" },
        { returnDocument: "after" },
      ),
    );
    if (!payment)
      return res
        .status(404)
        .json({ success: false, message: "Payment not found" });

    return res.json({
      success: true,
      message: "Payment confirmed",
      data: payment,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// 📥 Get Payment History
exports.getPayments = async (req, res) => {
  try {
    const payments = await withDetails(
      Payment.find(await recordFilter(req.user)).sort({ createdAt: -1 }),
    );

    return res.json({ success: true, count: payments.length, data: payments });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// 💳 Start an online payment (Tenant only)
exports.createOrder = async (req, res) => {
  try {
    const razorpay = razorpayClient.getRazorpay();
    if (!razorpay) return notConfigured(res);

    const { propertyId, amount } = req.body;
    if (!(await hasLease(req.user.id, propertyId))) return noLease(res);

    const order = await razorpay.orders.create({
      amount: Math.round(amount * 100), // rupees -> paise
      currency: "INR",
      receipt: "receipt_" + Date.now(),
      // Kept with the order, so verifyPayment doesn't rely on the browser
      notes: { tenantId: req.user.id, propertyId },
    });

    return res.json({ success: true, message: "Order created", data: order });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// 🔐 Check Razorpay's signature, then save the payment (Tenant only)
exports.verifyPayment = async (req, res) => {
  try {
    const razorpay = razorpayClient.getRazorpay();
    if (!razorpay) return notConfigured(res);

    const { order_id, payment_id, signature } = req.body;

    const expected = crypto
      .createHmac("sha256", process.env.RAZORPAY_SECRET)
      .update(`${order_id}|${payment_id}`)
      .digest();
    const received = Buffer.from(signature, "hex");

    if (
      received.length !== expected.length ||
      !crypto.timingSafeEqual(received, expected)
    )
      return res
        .status(400)
        .json({ success: false, message: "Invalid signature" });

    // The amount and property come from Razorpay's order, not the request
    const order = await razorpay.orders.fetch(order_id);
    if (order.notes?.tenantId !== req.user.id)
      return res
        .status(403)
        .json({ success: false, message: "This is not your payment" });

    // Upsert: sending the same payment twice still leaves one record
    const payment = await withDetails(
      Payment.findOneAndUpdate(
        { razorpayPaymentId: payment_id },
        {
          $setOnInsert: {
            tenant: req.user.id,
            property: order.notes.propertyId,
            amount: order.amount / 100, // paise -> rupees
            status: "paid",
          },
        },
        { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
      ),
    );

    return res.json({
      success: true,
      message: "Payment verified",
      data: payment,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Server error" });
  }
};
