const crypto = require("node:crypto");
const mongoose = require("mongoose");
const Product = require("../models/Product");
const Promotion = require("../models/Promotion");
const Order = require("../models/Order");

const roundCurrency = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;
const normalizeEmail = (value) => String(value || "").trim().toLowerCase();
const normalizePhone = (value) => {
  const digits = String(value || "").replace(/\D/g, "");
  return digits.length === 10 ? digits : "";
};

const identityKey = (value) =>
  crypto
    .createHmac("sha256", process.env.JWT_SECRET)
    .update(value)
    .digest("hex");

const serviceError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const getCartLines = async (items) => {
  if (!Array.isArray(items) || items.length === 0) {
    throw serviceError("Cart is empty");
  }
  if (items.length > 100) {
    throw serviceError("Too many products in the cart");
  }

  const quantities = new Map();
  for (const item of items) {
    const productId = String(item?.productId || "");
    const quantity = Number(item?.quantity);
    if (!mongoose.isValidObjectId(productId)) {
      throw serviceError("Invalid product in cart");
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw serviceError("Invalid product quantity");
    }
    quantities.set(productId, (quantities.get(productId) || 0) + quantity);
  }

  const ids = [...quantities.keys()];
  const products = await Product.find({ _id: { $in: ids } });
  const productById = new Map(products.map((product) => [String(product._id), product]));
  if (products.length !== ids.length) {
    throw serviceError("One or more products are no longer available", 404);
  }

  return ids.map((productId) => {
    const product = productById.get(productId);
    const quantity = quantities.get(productId);
    const price = Number(product.price) || 0;
    return {
      product,
      quantity,
      price,
      lineTotal: price * quantity,
    };
  });
};

const promotionMatchesLine = (promotion, line) => {
  switch (promotion.scope) {
    case "products":
      return promotion.productIds.some(
        (id) => String(id) === String(line.product._id)
      );
    case "categories":
      return promotion.categoryIds.some(
        (id) => String(id) === String(line.product.category)
      );
    case "brands":
      return promotion.brands.some(
        (brand) =>
          String(brand).trim().toLowerCase() ===
          String(line.product.brand || "").trim().toLowerCase()
      );
    default:
      return true;
  }
};

const promotionSummary = (promotion, discountAmount) => ({
  id: String(promotion._id),
  title: promotion.title,
  occasion: promotion.occasion,
  description: promotion.description,
  code: promotion.code || "",
  mode: promotion.mode,
  discountType: promotion.discountType,
  value: promotion.value,
  discountAmount: roundCurrency(discountAmount),
  scope: promotion.scope,
});

const hasAlreadyRedeemed = async (promotionId, email, phone) => {
  const identityPaths = [];
  if (email) {
    identityPaths.push({ "promotion.emailKey": identityKey(email) });
  }
  if (phone) {
    identityPaths.push({ "promotion.phoneKey": identityKey(phone) });
  }
  if (!identityPaths.length) return false;

  return Boolean(
    await Order.exists({
      "promotion.promotionId": promotionId,
      $or: identityPaths,
    })
  );
};

const calculateDiscount = (promotion, lines) => {
  const eligibleSubtotal = lines
    .filter((line) => promotionMatchesLine(promotion, line))
    .reduce((total, line) => total + line.lineTotal, 0);

  if (eligibleSubtotal <= 0) return null;

  const discountAmount =
    promotion.discountType === "percentage"
      ? (eligibleSubtotal * Number(promotion.value)) / 100
      : Math.min(eligibleSubtotal, Number(promotion.value));

  return roundCurrency(discountAmount);
};

const getActivePromotions = async () => {
  const now = new Date();
  return Promotion.find({
    isActive: true,
    startsAt: { $lte: now },
    endsAt: { $gte: now },
  }).sort({ endsAt: 1, createdAt: -1 });
};

const createQuote = async ({ items, email, phone, couponCode }) => {
  const normalizedEmail = normalizeEmail(email);
  const normalizedPhone = normalizePhone(phone);
  const lines = await getCartLines(items);
  const subtotal = roundCurrency(
    lines.reduce((total, line) => total + line.lineTotal, 0)
  );
  const activePromotions = await getActivePromotions();
  const automaticPromotions = [];

  for (const promotion of activePromotions) {
    if (promotion.mode !== "automatic") continue;
    if (!(await hasAlreadyRedeemed(promotion._id, normalizedEmail, normalizedPhone))) {
      const discountAmount = calculateDiscount(promotion, lines);
      if (discountAmount) {
        automaticPromotions.push({ promotion, discountAmount });
      }
    }
  }

  const normalizedCode = String(couponCode || "").trim().toUpperCase();
  let couponCandidate = null;
  if (normalizedCode) {
    const promotion = activePromotions.find(
      (candidate) =>
        candidate.mode === "coupon" && candidate.code === normalizedCode
    );
    if (!promotion) {
      throw serviceError("Coupon code is invalid, inactive, or expired");
    }
    if (
      await hasAlreadyRedeemed(
        promotion._id,
        normalizedEmail,
        normalizedPhone
      )
    ) {
      throw serviceError(
        "This coupon has already been used with this email or phone number",
        409
      );
    }

    const discountAmount = calculateDiscount(promotion, lines);
    if (!discountAmount) {
      throw serviceError("This coupon does not apply to the products in your cart");
    }
    couponCandidate = { promotion, discountAmount };
  }

  const candidates = [...automaticPromotions];
  if (couponCandidate) candidates.push(couponCandidate);
  candidates.sort((a, b) => b.discountAmount - a.discountAmount);
  const best = candidates[0] || null;
  const discountAmount = best ? best.discountAmount : 0;
  const eligiblePromotions = automaticPromotions.map(({ promotion, discountAmount: amount }) =>
    promotionSummary(promotion, amount)
  );

  if (couponCandidate) {
    eligiblePromotions.push(
      promotionSummary(couponCandidate.promotion, couponCandidate.discountAmount)
    );
  }

  return {
    lines,
    subtotal,
    discountAmount,
    totalPrice: roundCurrency(subtotal - discountAmount),
    appliedPromotion: best
      ? promotionSummary(best.promotion, best.discountAmount)
      : null,
    couponCode: normalizedCode,
    couponValid: !normalizedCode || Boolean(couponCandidate),
    availablePromotions: eligiblePromotions,
  };
};

const getPromotionIdentityKeys = ({ email, phone }) => ({
  emailKey: identityKey(normalizeEmail(email)),
  phoneKey: identityKey(normalizePhone(phone)),
});

const toPublicPromotion = (promotion) => ({
  _id: String(promotion._id),
  title: promotion.title,
  occasion: promotion.occasion,
  description: promotion.description,
  code: promotion.code || "",
  mode: promotion.mode,
  discountType: promotion.discountType,
  value: promotion.value,
  scope: promotion.scope,
  brands: promotion.scope === "brands" ? promotion.brands : [],
  startsAt: promotion.startsAt,
  endsAt: promotion.endsAt,
});

module.exports = {
  createQuote,
  getActivePromotions,
  getPromotionIdentityKeys,
  normalizeEmail,
  normalizePhone,
  serviceError,
  toPublicPromotion,
};
