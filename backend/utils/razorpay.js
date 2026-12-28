const Razorpay = require("razorpay");

let client;

// Created on first use, so the rest of the app runs without Razorpay keys.
exports.getRazorpay = () => {
  if (!process.env.RAZORPAY_KEY || !process.env.RAZORPAY_SECRET) return null;
  client ??= new Razorpay({
    key_id: process.env.RAZORPAY_KEY,
    key_secret: process.env.RAZORPAY_SECRET,
  });
  return client;
};
