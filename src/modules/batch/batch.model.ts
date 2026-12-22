import mongoose, { Schema } from "mongoose";
import type { IBatch } from "./batch.interface.js";

const batchSchema = new Schema<IBatch>(
  {
    operatorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Operator ID is required"],
      index: true,
    },

    cropId: {
      type: Schema.Types.ObjectId,
      ref: "Crop",
      required: [true, "Crop ID is required"],
      index: true,
    },

    title: {
      type: String,
      required: [true, "Batch title is required"],
      trim: true,
      maxlength: 150,
    },

    description: {
      type: String,
      required: [true, "Batch description is required"],
      trim: true,
      maxlength: 2000,
    },

    harvestDate: {
      type: Date,
      required: [true, "Harvest date is required"],
    },

    totalKg: {
      type: Number,
      required: true,
      min: [1, "Total quantity must be at least 1 kg"],
      validate: {
        validator: Number.isInteger,
        message: "Total quantity must be a whole number",
      },
    },

    availableKg: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "Available quantity must be a whole number",
      },
    },

    soldKg: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "Sold quantity must be a whole number",
      },
    },

    minOrderKg: {
      type: Number,
      required: true,
      min: [1, "Minimum order must be at least 1 kg"],
      validate: {
        validator: Number.isInteger,
        message: "Minimum order must be a whole number",
      },
    },

    pricePerKg: {
      type: Number,
      required: [true, "Price per kg is required"],
      min: [0.01, "Price must be greater than zero"],
    },

    status: {
      type: String,
      enum: [
        "open",
        "sold_out",
        "dispatched",
        "delivered",
        "cancelled",
      ],
      default: "open",
      index: true,
    },

    image: {
      type: String,
      trim: true,
    },

    district: {
      type: String,
      required: [true, "District is required"],
      trim: true,
    },

    location: {
      type: String,
      required: [true, "Location is required"],
      trim: true,
      maxlength: 300,
    },

    // Atomic idempotency marker for successful order stock deductions.
    stockDeductedOrderIds: {
      type: [Schema.Types.ObjectId],
      ref: "Order",
      default: [],
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "batches",
  }
);

batchSchema.index({ status: 1, harvestDate: 1 });
batchSchema.index({ cropId: 1, status: 1 });
batchSchema.index({ district: 1, status: 1 });
batchSchema.index({ createdAt: -1 });

const Batch =
  mongoose.models.Batch ||
  mongoose.model<IBatch>("Batch", batchSchema, "batches");

export default Batch;
