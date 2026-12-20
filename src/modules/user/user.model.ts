
import mongoose, { Schema } from "mongoose";
import {
  BANGLADESH_DISTRICTS,
  type IUser,
} from "./user.interface.js";

const userSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      minlength: [2, "Name must contain at least 2 characters"],
      maxlength: [100, "Name cannot exceed 100 characters"],
    },

    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },

    emailVerified: {
      type: Boolean,
      default: false,
    },

    image: {
      type: String,
      trim: true,
    },

    role: {
      type: String,
      enum: ["user", "operator", "admin"],
      default: "user",
      required: true,
    },

    phone: {
      type: String,
      trim: true,
      match: [
        /^(?:\+8801|01)[3-9]\d{8}$/,
        "Please provide a valid Bangladesh phone number",
      ],
    },

    district: {
      type: String,
      enum: BANGLADESH_DISTRICTS,
    },

    address: {
      type: String,
      trim: true,
      maxlength: 500,
    },

    farmName: {
      type: String,
      trim: true,
      maxlength: 150,
    },

    farmDescription: {
      type: String,
      trim: true,
      maxlength: 1000,
    },

    isVerified: {
      type: Boolean,
      default: false,
    },

    status: {
      type: String,
      enum: ["active", "suspended"],
      default: "active",
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "users",
  }
);

// Prevent duplicate model registration during development.
const User =
  mongoose.models.User ||
  mongoose.model<IUser>("User", userSchema, "users");

export default User;
