const mongoose = require("mongoose");

const orderSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    products: [
      {
        productId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Product",
        },
        name: String,
        price: Number,
        quantity: Number,
      },
    ],

    totalPrice: {
      type: Number,
      required: true,
    },

    subtotalPrice: {
      type: Number,
      default: 0,
    },

    discountAmount: {
      type: Number,
      default: 0,
    },

    promotion: {
      promotionId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Promotion",
      },
      title: String,
      code: String,
      mode: String,
      discountType: String,
      value: Number,
      discountAmount: Number,
      emailKey: String,
      phoneKey: String,
    },

    shippingAddress: {
      fullName: String,
      phone: String,
      address: String,
      city: String,
      state: String,
      pincode: String,
    },

    orderStatus: {
      type: String,
      enum: [
        "Pending",
        "Packed",
        "Shipped",
        "Delivered",
        "Cancelled",
      ],
      default: "Pending",
    },

    paymentMethod: {
      type: String,
      enum: ["COD", "Online"],
      default: "COD",
    },

    paymentStatus: {
      type: String,
      enum: ["Pending", "Paid", "Failed"],
      default: "Pending",
    },

    razorpayOrderId: {
      type: String,
      default: "",
    },

    razorpayPaymentId: {
      type: String,
      default: "",
    },

    // ==============================
    // SHIPPING / TRACKING
    // ==============================

    trackingId: {
      type: String,
      default: "",
    },

    courierName: {
      type: String,
      default: "",
    },

    trackingUrl: {
      type: String,
      default: "",
    },

    trackingStatus: {
      type: String,
      default: "Not Shipped",
    },

    estimatedDelivery: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

orderSchema.index(
  { "promotion.promotionId": 1, "promotion.emailKey": 1 },
  { unique: true, sparse: true }
);
orderSchema.index(
  { "promotion.promotionId": 1, "promotion.phoneKey": 1 },
  { unique: true, sparse: true }
);

// IMPORTANT
module.exports = mongoose.model("Order", orderSchema);