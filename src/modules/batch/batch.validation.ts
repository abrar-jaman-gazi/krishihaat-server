import { z } from "zod";

const objectIdSchema = z.string().regex(
  /^[0-9a-fA-F]{24}$/,
  "Invalid ID format."
);

export const createBatchSchema = z.object({
  cropId: objectIdSchema,
  title: z.string().trim().min(3).max(150),
  description: z.string().trim().min(10).max(2000),

  harvestDate: z.coerce.date().refine(
    (date) => date.getTime() > Date.now(),
    "Harvest date must be in the future."
  ),

  totalKg: z.number().int().min(1),
  minOrderKg: z.number().int().min(1),
  pricePerKg: z.number().positive(),

  image: z.string().trim().url().optional().or(z.literal("")),
  district: z.string().trim().min(2).max(100),
  location: z.string().trim().min(2).max(300),
}).refine(
  (data) => data.minOrderKg <= data.totalKg,
  {
    message: "Minimum order cannot exceed total quantity.",
    path: ["minOrderKg"],
  }
);

export const updateBatchSchema = z.object({
  title: z.string().trim().min(3).max(150).optional(),
  description: z.string().trim().min(10).max(2000).optional(),

  harvestDate: z.coerce.date().refine(
    (date) => date.getTime() > Date.now(),
    "Harvest date must be in the future."
  ).optional(),

  totalKg: z.number().int().min(1).optional(),
  minOrderKg: z.number().int().min(1).optional(),
  pricePerKg: z.number().positive().optional(),

  image: z.string().trim().url().optional().or(z.literal("")),
  district: z.string().trim().min(2).max(100).optional(),
  location: z.string().trim().min(2).max(300).optional(),
}).refine(
  (data) => Object.keys(data).length > 0,
  {
    message: "At least one field must be provided.",
  }
);

export const batchListQuerySchema = z.object({
  search: z.string().trim().optional(),
  cropId: objectIdSchema.optional(),
  district: z.string().trim().optional(),

  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),

  status: z.enum([
    "open",
    "sold_out",
    "dispatched",
    "delivered",
  ]).optional(),

  sort: z.enum([
    "newest",
    "oldest",
    "price_asc",
    "price_desc",
    "harvest_asc",
    "harvest_desc",
  ]).default("newest"),

  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(9),
}).refine(
  (data) =>
    data.minPrice === undefined ||
    data.maxPrice === undefined ||
    data.minPrice <= data.maxPrice,
  {
    message: "Minimum price cannot exceed maximum price.",
    path: ["minPrice"],
  }
);
