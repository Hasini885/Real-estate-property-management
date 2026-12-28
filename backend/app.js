const express = require("express");
const cors = require("cors");

const app = express();
const errorHandler = require("./middleware/errorHandler");
// ================= MIDDLEWARE =================
app.use(express.json()); // Parse JSON
app.use(cors()); // Enable CORS

// ================= ROUTES =================
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/properties", require("./routes/propertyRoutes"));

// Test route
app.get("/test", (req, res) => {
  res.send("API working");
});

// ================= PROTECTED ROUTE =================
const authMiddleware = require("./middleware/authMiddleware");

app.get("/api/protected", authMiddleware, (req, res) => {
  res.json({
    success: true,
    message: "Protected route accessed",
    data: { user: req.user },
  });
});

// payments
app.use("/api/payments", require("./routes/paymentRoutes"));

//leases
app.use("/api/leases", require("./routes/leaseRoutes"));
app.use(errorHandler);

module.exports = app;
