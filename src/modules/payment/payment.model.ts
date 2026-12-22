import mongoose, { Schema } from "mongoose";
import type { IPayment } from "./payment.interface.js";

const paymentSchema = new Schema<IPayment>(
  {
    orderId: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      required: [true, "Order ID is required"],
      index: true,
    },

    buyerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Buyer ID is required"],
      index: true,
    },

    amount: {
      type: Number,
      required: [true, "Payment amount is required"],
      min: [0.01, "Payment amount must be greater than zero"],
    },

    currency: {
      type: String,
      required: true,
      lowercase: true,
      default: "bdt",
      enum: ["bdt"],
    },

    method: {
      type: String,
      enum: ["stripe"],
      default: "stripe",
      required: true,
    },

    status: {
      type: String,
      enum: [
        "pending",
        "succeeded",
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

    stripeEventId: {
      type: String,
      trim: true,
      sparse: true,
      unique: true,
    },

    failureReason: {
      type: String,
      trim: true,
      maxlength: 500,
    },

    refundId: {
      type: String,
      trim: true,
      sparse: true,
      unique: true,
    },

    refundReason: {
      type: String,
      enum: ["stock_unavailable", "buyer_cancellation"],
    },

    refundedAmount: {
      type: Number,
      min: 0,
    },

    refundedAt: {
      type: Date,
    },

    paidAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "payments",
  }
);

paymentSchema.index({ buyerId: 1, createdAt: -1 });
paymentSchema.index({ orderId: 1, createdAt: -1 });
paymentSchema.index({ status: 1, createdAt: -1 });

const Payment =
  mongoose.models.Payment ||
  mongoose.model<IPayment>("Payment", paymentSchema, "payments");

export default Payment;