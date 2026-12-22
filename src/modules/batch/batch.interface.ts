import type { Types } from "mongoose";

export type BatchStatus =
  | "open"
  | "sold_out"
  | "dispatched"
  | "delivered"
  | "cancelled";

export interface IBatch {
  operatorId: Types.ObjectId;
  cropId: Types.ObjectId;

  title: string;
  description: string;
  harvestDate: Date;

  totalKg: number;
  availableKg: number;
  soldKg: number;
  minOrderKg: number;

  pricePerKg: number;
  status: BatchStatus;

  image?: string;
  district: string;
  location: string;

  // Records orders whose stock has already been deducted.
  stockDeductedOrderIds: Types.ObjectId[];

  createdAt: Date;
  updatedAt: Date;
}
