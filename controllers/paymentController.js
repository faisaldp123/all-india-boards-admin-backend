const crypto = require("node:crypto");
const mongoose = require("mongoose");
const Razorpay = require("razorpay");
const Order = require("../models/Order");
const User = require("../models/User");
const { sendOrderConfirmationEmail } = require("./orderController");

const keyId = String(process.env.RAZORPAY_KEY_ID || "").trim();
const keySecret = String(
  process.env.RAZORPAY_KEY_SECRET || process.env.RAZORPAY_SECRET || ""
).trim();

let razorpay;

if (keyId && keySecret) {
  razorpay = new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });
} else {
  console.warn(
    "Razorpay not configured: set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET"
  );
}

exports.createPayment = async (req, res) => {
  try {
    if (!razorpay) {
      return res.status(503).json({
        message: "Payment service is not configured",
      });
    }

    const orderId = String((req.body || {}).orderId || "");
    if (!mongoose.isValidObjectId(orderId)) {
      return res.status(400).json({ message: "A valid orderId is required" });
    }

    const order = await Order.findOne({
      _id: orderId,
      userId: req.user.id,
      paymentMethod: "Online",
    });

    if (!order) {
      return res.status(404).json({ message: "Online order not found" });
    }
    if (order.paymentStatus === "Paid") {
      return res.status(409).json({ message: "This order is already paid" });
    }

    let razorpayOrder;
    if (order.razorpayOrderId) {
      razorpayOrder = await razorpay.orders.fetch(order.razorpayOrderId);
    } else {
      const amount = Math.round(Number(order.totalPrice) * 100);
      if (!Number.isSafeInteger(amount) || amount <= 0) {
        return res.status(400).json({ message: "Order total is invalid" });
      }

      razorpayOrder = await razorpay.orders.create({
        amount,
        currency: "INR",
        receipt: String(order._id),
      });
      order.razorpayOrderId = razorpayOrder.id;
      await order.save();
    }

    return res.json({
      id: razorpayOrder.id,
      amount: razorpayOrder.amount,
      currency: razorpayOrder.currency,
      keyId,
    });
  } catch (error) {
    console.error("RAZORPAY CREATE ORDER ERROR:", error);
    return res.status(502).json({
      message: "Unable to create a Razorpay payment order",
    });
  }
};

exports.verifyPayment = async (req, res) => {
  try {
    if (!razorpay) {
      return res.status(503).json({
        message: "Payment service is not configured",
      });
    }

    const {
      orderId,
      razorpay_order_id: razorpayOrderId,
      razorpay_payment_id: razorpayPaymentId,
      razorpay_signature: signature,
    } = req.body || {};

    if (
      !mongoose.isValidObjectId(String(orderId || "")) ||
      typeof razorpayOrderId !== "string" ||
      !razorpayOrderId.trim() ||
      typeof razorpayPaymentId !== "string" ||
      !razorpayPaymentId.trim() ||
      typeof signature !== "string" ||
      !/^[a-f0-9]{64}$/i.test(signature)
    ) {
      return res.status(400).json({ message: "Invalid payment verification data" });
    }

    const order = await Order.findOne({
      _id: orderId,
      userId: req.user.id,
      paymentMethod: "Online",
      razorpayOrderId,
    });

    if (!order) {
      return res.status(404).json({ message: "Payment order not found" });
    }

    const expectedSignature = crypto
      .createHmac("sha256", keySecret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest("hex");
    const expectedBuffer = Buffer.from(expectedSignature, "hex");
    const signatureBuffer = Buffer.from(signature, "hex");

    if (
      expectedBuffer.length !== signatureBuffer.length ||
      !crypto.timingSafeEqual(expectedBuffer, signatureBuffer)
    ) {
      return res.status(400).json({ message: "Payment signature is invalid" });
    }

    if (order.paymentStatus === "Paid") {
      if (order.razorpayPaymentId !== razorpayPaymentId) {
        return res.status(409).json({ message: "Order is already paid" });
      }
      return res.json({ success: true, orderId: String(order._id) });
    }

    order.paymentStatus = "Paid";
    order.razorpayPaymentId = razorpayPaymentId;
    await order.save();

    const customer = await User.findById(req.user.id).select("name email");
    await sendOrderConfirmationEmail(order, customer);

    return res.json({ success: true, orderId: String(order._id) });
  } catch (error) {
    console.error("RAZORPAY VERIFY PAYMENT ERROR:", error);
    return res.status(500).json({
      message: "Unable to verify the Razorpay payment",
    });
  }
};
