const express = require("express");
const router = express.Router();

const {
  createBrand,
  getBrands,
  updateBrand,
  deleteBrand,
} = require("../controllers/brandController");

const auth = require("../middleware/authMiddleware");
const admin = require("../middleware/adminMiddleware");

router.get("/", getBrands);
router.post("/", auth, admin, createBrand);
router.put("/:id", auth, admin, updateBrand);
router.delete("/:id", auth, admin, deleteBrand);

module.exports = router;
