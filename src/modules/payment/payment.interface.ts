import type { Types } from "mongoose";

export type PaymentStatus =
  | "pending"
  | "succeeded"
  | "failed"
  | "refund_pending"
  | "refunded";

export type PaymentMethod = "stripe";

export type RefundReason =
  | "stock_unavailable"
  | "buyer_cancellation";

export interface IPayment {
  orderId: Types.ObjectId;
  buyerId: Types.ObjectId;

  amount: number;
  currency: string;

  method: PaymentMethod;
  status: PaymentStatus;

  stripeCheckoutSessionId?: string;
  stripePaymentIntentId?: string;
  stripeEventId?: string;

  failureReason?: string;
  refundId?: string;
  refundReason?: RefundReason;
  refundedAmount?: number;
  refundedAt?: Date;

  paidAt?: Date;

  createdAt: Date;
  updatedAt: Date;
}