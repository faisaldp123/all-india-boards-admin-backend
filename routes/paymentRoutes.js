const express = require("express");
const router = express.Router();

const {
  createPayment,
  verifyPayment,
} = require("../controllers/paymentController");
const auth = require("../middleware/authMiddleware");

router.post("/create", auth, createPayment);
router.post("/verify", auth, verifyPayment);

module.exports = router;