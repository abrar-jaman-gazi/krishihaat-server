
import mongoose, { Schema } from "mongoose";
import type { ICrop } from "./crop.interface.js";

const cropSchema = new Schema<ICrop>(
  {
    name: {
      type: String,
      required: [true, "Crop name is required"],
      trim: true,
      unique: true,
      maxlength: 100,
    },

    slug: {
      type: String,
      required: [true, "Crop slug is required"],
      unique: true,
      lowercase: true,
      trim: true,
    },

    category: {
      type: String,
      required: true,
      enum: [
        "vegetables",
        "fruits",
        "grains",
        "spices",
        "pulses",
        "other",
      ],
    },

    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },

    image: {
      type: String,
      trim: true,
    },

    unit: {
      type: String,
      enum: ["kg"],
      default: "kg",
      required: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "crops",
  }
);

const Crop =
  mongoose.models.Crop ||
  mongoose.model<ICrop>("Crop", cropSchema, "crops");

export default Crop;
