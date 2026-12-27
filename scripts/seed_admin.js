// Seed or update the default admin user in the MongoDB "users" collection.
// Safe to run repeatedly (upserts by email). Run: node scripts/seed_admin.js
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });
require("dotenv").config({ path: path.resolve(__dirname, "../.env.local") });
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const MONGODB_URI = process.env.MONGO_URI;
const ADMIN_NAME = process.env.ADMIN_NAME || "Admin";
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || "admin@klot.com").trim().toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123";

if (!MONGODB_URI) {
  console.error("❌ MONGO_URI is not defined in .env or .env.local");
  process.exit(1);
}

const UserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    password: { type: String, required: true },
    role: { type: String, enum: ["user", "admin"], default: "user" },
  },
  { timestamps: true }
);

const User = mongoose.models.User || mongoose.model("User", UserSchema);

async function main() {
  await mongoose.connect(MONGODB_URI);
  console.log("✅ Connected to MongoDB");

  const hashedPassword = await bcrypt.hash(ADMIN_PASSWORD, 10);

  const admin = await User.findOneAndUpdate(
    { email: ADMIN_EMAIL },
    {
      $set: {
        name: ADMIN_NAME,
        email: ADMIN_EMAIL,
        password: hashedPassword,
        role: "admin",
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  const verified = await bcrypt.compare(ADMIN_PASSWORD, admin.password);
  console.log(`✅ Admin user seeded in "users" collection:`);
  console.log(`   _id:      ${admin._id}`);
  console.log(`   name:     ${admin.name}`);
  console.log(`   email:    ${admin.email}`);
  console.log(`   role:     ${admin.role}`);
  console.log(`   verified: ${verified}`);

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error("❌ Failed to seed admin user:", err.message);
  process.exit(1);
});
