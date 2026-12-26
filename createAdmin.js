const crypto = require("node:crypto");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
require("dotenv").config();

const Admin = require("./models/Admin");

const email = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();

async function createAdmin() {
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is required");
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Set ADMIN_EMAIL to a valid email address");
  }

  await mongoose.connect(process.env.MONGO_URI);

  const existingAdmin = await Admin.findOne({ email }).select("_id");
  if (existingAdmin) {
    throw new Error(`An admin with ${email} already exists; no changes made`);
  }

  const temporaryPassword = crypto.randomBytes(24).toString("hex");
  const hashedPassword = await bcrypt.hash(temporaryPassword, 12);

  await Admin.create({
    email,
    password: hashedPassword,
    role: "superadmin",
  });

  console.log(`Admin created for ${email}`);
  console.log(`Temporary password (shown once): ${temporaryPassword}`);
}

createAdmin()
  .catch((error) => {
    const rawMessage = String(error?.message || "Unknown error");
    const message = process.env.MONGO_URI
      ? rawMessage.replace(process.env.MONGO_URI, "[configured MongoDB URI]")
      : rawMessage;
    console.error("Admin creation failed:", message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });
