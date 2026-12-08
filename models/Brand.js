const mongoose = require("mongoose");
const slugify = require("slugify");

const brandSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, unique: true, sparse: true, trim: true },
  },
  { timestamps: true }
);

brandSchema.pre("save", function () {
  if (this.name) this.slug = slugify(this.name, { lower: true, strict: true });
});

brandSchema.pre("findOneAndUpdate", function () {
  const update = this.getUpdate();
  if (update?.name) {
    update.slug = slugify(update.name, { lower: true, strict: true });
    this.setUpdate(update);
  }
});

module.exports = mongoose.model("Brand", brandSchema);
