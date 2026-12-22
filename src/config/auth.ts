
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import mongoose from "mongoose";

// Ensure MongoDB is connected before initializing BetterAuth.
const database = mongoose.connection.db;

if (!database) {
  throw new Error(
    "MongoDB must be connected before BetterAuth is initialized"
  );
}

// Reuse the existing Mongoose MongoDB client.
const mongoClient = mongoose.connection.getClient();

// Validate the BetterAuth secret.
const betterAuthSecret = process.env.BETTER_AUTH_SECRET;

if (!betterAuthSecret) {
  throw new Error(
    "BETTER_AUTH_SECRET is missing from environment variables"
  );
}

const auth = betterAuth({
  appName: "KrishiHaat",

  baseURL: process.env.BETTER_AUTH_URL || "http://localhost:5001",

  // Allow requests from the frontend application.
 trustedOrigins: [
  process.env.CLIENT_URL || "http://localhost:3000",
  "http://localhost:3000",
],

  secret: betterAuthSecret,

  // Reuse the existing MongoDB connection.
  database: mongodbAdapter(database, {
    client: mongoClient,
  }),

  // Reuse the existing KrishiHaat users collection.
  user: {
    modelName: "users",

    additionalFields: {
      role: {
        type: ["user", "operator", "admin"],
        required: false,
        defaultValue: "user",
        input: false,
      },

      phone: {
        type: "string",
        required: false,
      },

      district: {
        type: "string",
        required: false,
      },

      address: {
        type: "string",
        required: false,
      },

      farmName: {
        type: "string",
        required: false,
      },

      farmDescription: {
        type: "string",
        required: false,
      },

      isVerified: {
        type: "boolean",
        required: false,
        defaultValue: false,
        input: false,
      },

      status: {
        type: ["active", "suspended"],
        required: false,
        defaultValue: "active",
        input: false,
      },
    },
  },

  // Separate BetterAuth internal collections.
  session: {
    modelName: "auth_sessions",
  },

  account: {
    modelName: "auth_accounts",
  },

  verification: {
    modelName: "auth_verifications",
  },

  // Email and password authentication.
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },

  // Use MongoDB ObjectIds for users.
  // Use UUIDs for other authentication records.
  advanced: {
  database: {
    generateId: false,
  },

  defaultCookieAttributes: {
    sameSite: "none",
    secure: true,
    httpOnly: true,
  },
},
});

export default auth;
