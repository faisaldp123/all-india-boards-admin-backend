const mongoose = require("mongoose");
const Brand = require("../models/Brand");
const Category = require("../models/Category");
const Order = require("../models/Order");
const Product = require("../models/Product");
const Promotion = require("../models/Promotion");
const User = require("../models/User");
const {
  createQuote,
  getActivePromotions,
  serviceError,
  toPublicPromotion,
} = require("../utils/promotionService");

const parseIds = (value, label) => {
  if (!Array.isArray(value)) {
    throw serviceError(`${label} must be a list`);
  }
  const ids = [...new Set(value.map((item) => String(item)))];
  if (ids.some((id) => !mongoose.isValidObjectId(id))) {
    throw serviceError(`One or more ${label.toLowerCase()} are invalid`);
  }
  return ids;
};

const validatePayload = async (body = {}) => {
  const title = String(body.title || "").trim();
  const mode = String(body.mode || "");
  const discountType = String(body.discountType || "");
  const scope = String(body.scope || "all");
  const value = Number(body.value);
  const startsAt = new Date(body.startsAt);
  const endsAt = new Date(body.endsAt);

  if (!title) throw serviceError("Promotion title is required");
  if (!["automatic", "coupon"].includes(mode)) {
    throw serviceError("Choose automatic offer or coupon code");
  }
  if (!["percentage", "fixed"].includes(discountType)) {
    throw serviceError("Choose a valid discount type");
  }
  if (!Number.isFinite(value) || value <= 0) {
    throw serviceError("Discount value must be greater than zero");
  }
  if (discountType === "percentage" && value > 100) {
    throw serviceError("Percentage discount cannot exceed 100%");
  }
  if (!["all", "products", "categories", "brands"].includes(scope)) {
    throw serviceError("Choose a valid promotion scope");
  }
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
    throw serviceError("Start and end dates are required");
  }
  if (startsAt >= endsAt) {
    throw serviceError("End date must be after the start date");
  }

  let code;
  if (mode === "coupon") {
    code = String(body.code || "").trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,30}$/.test(code)) {
      throw serviceError("Coupon code must be 3-30 letters, numbers, dashes, or underscores");
    }
  }

  const productIds =
    scope === "products" ? parseIds(body.productIds, "Products") : [];
  const categoryIds =
    scope === "categories" ? parseIds(body.categoryIds, "Categories") : [];
  const brands =
    scope === "brands"
      ? [...new Set((Array.isArray(body.brands) ? body.brands : []).map((name) => String(name).trim()).filter(Boolean))]
      : [];

  if (scope === "products" && !productIds.length) {
    throw serviceError("Choose at least one product");
  }
  if (scope === "categories" && !categoryIds.length) {
    throw serviceError("Choose at least one category");
  }
  if (scope === "brands" && !brands.length) {
    throw serviceError("Choose at least one brand");
  }

  if (
    productIds.length &&
    (await Product.countDocuments({ _id: { $in: productIds } })) !==
      productIds.length
  ) {
    throw serviceError("One or more selected products no longer exist");
  }
  if (
    categoryIds.length &&
    (await Category.countDocuments({ _id: { $in: categoryIds } })) !==
      categoryIds.length
  ) {
    throw serviceError("One or more selected categories no longer exist");
  }
  if (brands.length) {
    const storedBrands = await Brand.find({ name: { $in: brands } }).select("name");
    const storedNames = new Set(
      storedBrands.map((brand) => brand.name.toLowerCase())
    );
    if (brands.some((brand) => !storedNames.has(brand.toLowerCase()))) {
      throw serviceError("One or more selected brands no longer exist");
    }
  }

  const isActive =
    body.isActive === undefined
      ? true
      : body.isActive === true || body.isActive === "true";

  return {
    title,
    occasion: String(body.occasion || "").trim(),
    description: String(body.description || "").trim(),
    mode,
    code,
    discountType,
    value,
    scope,
    productIds,
    categoryIds,
    brands,
    startsAt,
    endsAt,
    isActive,
  };
};

const sendError = (res, error, context) => {
  if (error.code === 11000) {
    return res.status(409).json({ message: "That coupon code is already in use" });
  }
  if (error.statusCode) {
    return res.status(error.statusCode).json({ message: error.message });
  }
  console.error(`${context}:`, error);
  return res.status(500).json({ message: "Unable to process promotion request" });
};

exports.getActivePromotions = async (_req, res) => {
  try {
    const promotions = await getActivePromotions();
    return res.json(promotions.map(toPublicPromotion));
  } catch (error) {
    return sendError(res, error, "GET ACTIVE PROMOTIONS ERROR");
  }
};

exports.getPromotions = async (_req, res) => {
  try {
    const promotions = await Promotion.find().sort({ createdAt: -1 });
    return res.json(promotions);
  } catch (error) {
    return sendError(res, error, "GET PROMOTIONS ERROR");
  }
};

exports.getPromotionOptions = async (_req, res) => {
  try {
    const [products, categories, brands] = await Promise.all([
      Product.find().select("name brand category").populate("category", "name").sort({ name: 1 }).lean(),
      Category.find().select("name").sort({ name: 1 }).lean(),
      Brand.find().select("name").sort({ name: 1 }).lean(),
    ]);
    return res.json({ products, categories, brands });
  } catch (error) {
    return sendError(res, error, "GET PROMOTION OPTIONS ERROR");
  }
};

exports.createPromotion = async (req, res) => {
  try {
    await Promotion.init();
    const payload = await validatePayload(req.body);
    const promotion = await Promotion.create(payload);
    return res.status(201).json(promotion);
  } catch (error) {
    return sendError(res, error, "CREATE PROMOTION ERROR");
  }
};

exports.updatePromotion = async (req, res) => {
  try {
    await Promotion.init();
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw serviceError("Invalid promotion ID");
    }
    const promotion = await Promotion.findById(req.params.id);
    if (!promotion) throw serviceError("Promotion not found", 404);

    Object.assign(promotion, await validatePayload(req.body));
    await promotion.save();
    return res.json(promotion);
  } catch (error) {
    return sendError(res, error, "UPDATE PROMOTION ERROR");
  }
};

exports.deletePromotion = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw serviceError("Invalid promotion ID");
    }
    const promotion = await Promotion.findById(req.params.id);
    if (!promotion) throw serviceError("Promotion not found", 404);

    const redemptionCount = await Order.countDocuments({
      "promotion.promotionId": promotion._id,
    });
    if (redemptionCount) {
      throw serviceError(
        "This promotion has already been used. Deactivate it instead of deleting it.",
        409
      );
    }

    await promotion.deleteOne();
    return res.json({ message: "Promotion deleted" });
  } catch (error) {
    return sendError(res, error, "DELETE PROMOTION ERROR");
  }
};

exports.quotePromotions = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select("email");
    if (!user?.email) {
      throw serviceError("Your account needs an email address to use promotions");
    }

    const quote = await createQuote({
      items: req.body.products,
      email: user.email,
      phone: req.body.phone,
      couponCode: req.body.couponCode,
    });
    const { lines, ...response } = quote;
    return res.json(response);
  } catch (error) {
    return sendError(res, error, "QUOTE PROMOTIONS ERROR");
  }
};
