import { z } from "zod";

const objectIdSchema = z.string().regex(
  /^[0-9a-fA-F]{24}$/,
  "Invalid batch ID."
);

export const createOrderSchema = z.object({
  batchId: objectIdSchema,

  quantityKg: z.number().int().min(1),

  deliveryAddress: z.string().trim().min(5).max(500),

  district: z.string().trim().min(2).max(100),

  contactPhone: z.string().trim().regex(
    /^(\+?8801|01)[3-9]\d{8}$/,
    "Please provide a valid Bangladesh phone number."
  ),
});

export const orderListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(9),
  status: z.enum([
    "pending",
    "confirmed",
    "cancelled",
    "completed",
  ]).optional(),
});
