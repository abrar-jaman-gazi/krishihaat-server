
import type { Types } from "mongoose";

export type OrderStatus =
  | "pending"
  | "confirmed"
  | "cancelled"
  | "completed";

export type OrderPaymentStatus =
  | "pending"
  | "paid"
  | "failed"
  | "refund_pending"
  | "refunded";

export interface IOrder {
  buyerId: Types.ObjectId;
  batchId: Types.ObjectId;

  quantityKg: number;

  // Price snapshot at the time the buyer places the order.
  pricePerKg: number;
  totalAmount: number;

  status: OrderStatus;
  paymentStatus: OrderPaymentStatus;

  // Stripe references for checkout and payment verification.
  stripeCheckoutSessionId?: string;
  stripePaymentIntentId?: string;

  // Delivery information saved with the order.
  deliveryAddress: string;
  district: string;
  contactPhone: string;

  cancellationReason?: string;

  paidAt?: Date;
  cancelledAt?: Date;
  refundedAt?: Date;

  createdAt: Date;
  updatedAt: Date;
}
