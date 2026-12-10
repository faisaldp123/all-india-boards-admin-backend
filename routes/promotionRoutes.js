const express = require("express");
const {
  createPromotion,
  deletePromotion,
  getActivePromotions,
  getPromotionOptions,
  getPromotions,
  quotePromotions,
  updatePromotion,
} = require("../controllers/promotionController");
const auth = require("../middleware/authMiddleware");
const admin = require("../middleware/adminMiddleware");

const router = express.Router();

router.get("/active", getActivePromotions);
router.post("/quote", auth, quotePromotions);
router.get("/options", auth, admin, getPromotionOptions);
router.get("/", auth, admin, getPromotions);
router.post("/", auth, admin, createPromotion);
router.put("/:id", auth, admin, updatePromotion);
router.delete("/:id", auth, admin, deletePromotion);

module.exports = router;
