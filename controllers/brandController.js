const Brand = require("../models/Brand");
const slugify = require("slugify");

const escaped = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const brandSlug = (name) => slugify(name, { lower: true, strict: true });

exports.createBrand = async (req, res) => {
  try {
    const name = String(req.body?.name || "").trim();
    if (!name) return res.status(400).json({ message: "Brand name is required" });

    const slug = brandSlug(name);
    const existing = await Brand.findOne({
      $or: [{ slug }, { name: { $regex: `^${escaped(name)}$`, $options: "i" } }],
    });
    if (existing) return res.status(400).json({ message: "Brand already exists" });

    const brand = await Brand.create({ name, slug });
    res.status(201).json(brand);
  } catch (error) {
    res.status(500).json({ message: "Could not create brand", error: error.message });
  }
};

exports.getBrands = async (_req, res) => {
  try {
    res.json(await Brand.find().sort({ name: 1 }));
  } catch (error) {
    res.status(500).json({ message: "Could not fetch brands", error: error.message });
  }
};

exports.updateBrand = async (req, res) => {
  try {
    const name = String(req.body?.name || "").trim();
    if (!name) return res.status(400).json({ message: "Brand name is required" });

    const slug = brandSlug(name);
    const existing = await Brand.findOne({
      _id: { $ne: req.params.id },
      $or: [{ slug }, { name: { $regex: `^${escaped(name)}$`, $options: "i" } }],
    });
    if (existing) return res.status(400).json({ message: "Brand already exists" });

    const brand = await Brand.findByIdAndUpdate(req.params.id, { name, slug }, { new: true, runValidators: true });
    if (!brand) return res.status(404).json({ message: "Brand not found" });
    res.json(brand);
  } catch (error) {
    res.status(500).json({ message: "Could not update brand", error: error.message });
  }
};

exports.deleteBrand = async (req, res) => {
  try {
    const brand = await Brand.findByIdAndDelete(req.params.id);
    if (!brand) return res.status(404).json({ message: "Brand not found" });
    res.json({ message: "Brand deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Could not delete brand", error: error.message });
  }
};
