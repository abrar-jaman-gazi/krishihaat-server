import "dotenv/config";
import connectDB from "../config/db.js";
import User from "../modules/user/user.model.js";

const checkUserRole = async () => {
  try {
    await connectDB();

    const users = await User.find({})
      .select("name email role status isVerified")
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    console.table(
      users.map((user) => ({
        name: user.name,
        email: user.email,
        role: user.role ?? "MISSING",
        status: user.status ?? "MISSING",
        isVerified: user.isVerified,
      }))
    );
  } catch (error) {
    console.error("Could not check user roles:", error);
    process.exitCode = 1;
  } finally {
    const mongoose = await import("mongoose");
    await mongoose.default.disconnect();
  }
};

checkUserRole();
