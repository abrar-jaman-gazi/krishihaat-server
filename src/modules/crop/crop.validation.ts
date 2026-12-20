
import { z } from "zod";

export const cropCategories = [
  "vegetables",
  "fruits",
  "grains",
  "spices",
  "pulses",
  "other",
] as const;

export const createCropSchema = z.object({
  name: z.string().trim().min(2).max(100),
  category: z.enum(cropCategories),
  description: z.string().trim().min(5).max(1000),
  image: z.string().trim().url().optional().or(z.literal("")),
  unit: z.literal("kg").default("kg"),
});

export const updateCropSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  category: z.enum(cropCategories).optional(),
  description: z.string().trim().min(5).max(1000).optional(),
  image: z.string().trim().url().optional().or(z.literal("")),
  unit: z.literal("kg").optional(),
  isActive: z.boolean().optional(),
}).refine(
  (data) => Object.keys(data).length > 0,
  { message: "At least one field must be provided." }
);

export const updateCropStatusSchema = z.object({
  isActive: z.boolean(),
});
