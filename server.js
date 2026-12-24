require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const paymentRoutes = require("./routes/paymentRoutes");
const adminRoutes = require("./routes/adminRoutes");

const app = express();
const mongoUri = (process.env.MONGO_URI || "").trim();
const port = Number(process.env.PORT || 5000);

if (!mongoUri) {
  throw new Error("MONGO_URI is required");
}

if (!/^mongodb(?:\+srv)?:\/\//.test(mongoUri)) {
  throw new Error(
    "Invalid MONGO_URI: use a full MongoDB connection string starting with mongodb+srv:// or mongodb://. In Render, enter only the URI value, without MONGO_URI= or surrounding quotes."
  );
}

if (!process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET is required");
}

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be a valid port number");
}

app.use(express.json());

const allowedOrigins = [
  "http://localhost:3000",
  "http://localhost:3001",
  "http://localhost:3002",
  "https://all-india-boards-admin-panel.onrender.com"
];

app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin || allowedOrigins.indexOf(origin) !== -1) {
        callback(null, true);
      } else {
        callback(null, true); // Fallback to allow other origins
      }
    },
    credentials: true,
  })
);

app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/categories", require("./routes/categoryRoutes"));
app.use("/api/brands", require("./routes/brandRoutes"));
app.use("/api/products", require("./routes/productRoutes"));
app.use("/api/cart", require("./routes/cartRoutes"));
app.use("/api/wishlist", require("./routes/wishlistRoutes"));
app.use("/api/reviews", require("./routes/reviewRoutes"));
app.use("/api/orders", require("./routes/orderRoutes"));
app.use("/api/recently-viewed", require("./routes/recentlyViewedRoutes"));
app.use("/api/payment", paymentRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/home-content", require("./routes/homeContentRoutes"));
app.use("/api/promotions", require("./routes/promotionRoutes"));

async function startServer() {
  await mongoose.connect(mongoUri);
  console.log("MongoDB Connected");
  app.listen(port, "0.0.0.0", () => {
    console.log(`Server running on port ${port}`);
  });
}

startServer().catch((error) => {
  console.error("Server startup failed:", error);
  process.exit(1);
});
