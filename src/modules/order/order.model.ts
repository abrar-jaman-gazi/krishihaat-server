
import mongoose, { Schema } from "mongoose";
import type { IOrder } from "./order.interface.js";

const orderSchema = new Schema<IOrder>(
  {
    buyerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Buyer ID is required"],
      index: true,
    },

    batchId: {
      type: Schema.Types.ObjectId,
      ref: "Batch",
      required: [true, "Batch ID is required"],
      index: true,
    },

    quantityKg: {
      type: Number,
      required: [true, "Order quantity is required"],
      min: [1, "Order quantity must be at least 1 kg"],
      validate: {
        validator: Number.isInteger,
        message: "Order quantity must be a whole number",
      },
    },

    pricePerKg: {
      type: Number,
      required: [true, "Price per kg is required"],
      min: [0.01, "Price must be greater than zero"],
    },

    totalAmount: {
      type: Number,
      required: [true, "Total amount is required"],
      min: [0.01, "Total amount must be greater than zero"],
    },

    status: {
      type: String,
      enum: ["pending", "confirmed", "cancelled", "completed"],
      default: "pending",
      index: true,
    },

    paymentStatus: {
      type: String,
      enum: [
        "pending",
        "paid",
        "failed",
        "refund_pending",
        "refunded",
      ],
      default: "pending",
      index: true,
    },

    stripeCheckoutSessionId: {
      type: String,
      trim: true,
      sparse: true,
      unique: true,
    },

    stripePaymentIntentId: {
      type: String,
      trim: true,
      sparse: true,
      unique: true,
    },

    deliveryAddress: {
      type: String,
      required: [true, "Delivery address is required"],
      trim: true,
      maxlength: 500,
    },

    district: {
      type: String,
      required: [true, "Delivery district is required"],
      trim: true,
    },

    contactPhone: {
      type: String,
      required: [true, "Contact phone is required"],
      trim: true,
      match: [
        /^(\+?8801|01)[3-9]\d{8}$/,
        "Please provide a valid Bangladesh phone number",
      ],
    },

    cancellationReason: {
      type: String,
      trim: true,
      maxlength: 500,
    },

    paidAt: {
      type: Date,
    },

    cancelledAt: {
      type: Date,
    },

    refundedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "orders",
  }
);

// Indexes for buyer order history and batch order management.
orderSchema.index({ buyerId: 1, createdAt: -1 });
orderSchema.index({ batchId: 1, createdAt: -1 });
orderSchema.index({ paymentStatus: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });

const Order =
  mongoose.models.Order ||
  mongoose.model<IOrder>("Order", orderSchema, "orders");

export default Order;
