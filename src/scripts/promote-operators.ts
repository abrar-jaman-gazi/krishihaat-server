import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import User from "../modules/user/user.model.js";

const operators = [
  {
    email: "rahim.farmer@krishihaat.com",
    farmName: "Rahim's Fresh Farm",
    farmDescription:
      "A local farm providing fresh vegetables and seasonal produce.",
  },
  {
    email: "karim.farmer@krishihaat.com",
    farmName: "Karim's Harvest Farm",
    farmDescription:
      "A local agricultural farm producing quality fruits and grains.",
  },
];

async function promoteOperators() {
  try {
    await connectDB();

    // Verify both accounts exist before changing either one.
    const users = await User.find({
      email: { $in: operators.map((operator) => operator.email) },
    });

    const foundEmails = new Set(users.map((user) => user.email));
    const missingEmails = operators
      .filter((operator) => !foundEmails.has(operator.email))
      .map((operator) => operator.email);

    if (missingEmails.length > 0) {
      throw new Error(
        `These accounts were not found: ${missingEmails.join(", ")}`
      );
    }

    for (const operator of operators) {
      await User.updateOne(
        { email: operator.email },
        {
          $set: {
            role: "operator",
            isVerified: true,
            farmName: operator.farmName,
            farmDescription: operator.farmDescription,
          },
        }
      );

      console.log(`Promoted and verified: ${operator.email}`);
    }

    const updatedUsers = await User.find({
      email: { $in: operators.map((operator) => operator.email) },
    }).select("name email role isVerified farmName");

    console.log("\nUpdated operator accounts:");
    console.log(JSON.stringify(updatedUsers, null, 2));
  } catch (error) {
    console.error("Operator promotion failed:", error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

promoteOperators();
