
import { z } from "zod";
import { BANGLADESH_DISTRICTS } from "./user.interface.js";

const phoneRegex = /^(?:\+8801|01)[3-9]\d{8}$/;

export const updateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must contain at least 2 characters.")
    .max(100, "Name cannot exceed 100 characters."),

  image: z
    .string()
    .trim()
    .max(2048, "Image URL is too long.")
    .refine(
      (value) => {
        if (!value) return true;

        try {
          const url = new URL(value);
          return url.protocol === "http:" || url.protocol === "https:";
        } catch {
          return false;
        }
      },
      "Please provide a valid HTTP or HTTPS image URL."
    )
    .optional(),

  phone: z
    .string()
    .trim()
    .refine(
      (value) => !value || phoneRegex.test(value),
      "Please provide a valid Bangladesh phone number."
    )
    .optional(),

  district: z
    .string()
    .refine(
      (value) =>
        !value ||
        BANGLADESH_DISTRICTS.includes(
          value as (typeof BANGLADESH_DISTRICTS)[number]
        ),
      "Please select a valid district."
    )
    .optional(),

  address: z
    .string()
    .trim()
    .max(500, "Address cannot exceed 500 characters.")
    .optional(),

  farmName: z
    .string()
    .trim()
    .max(150, "Farm name cannot exceed 150 characters.")
    .optional(),
});

export type UpdateProfileInput = z.infer<
  typeof updateProfileSchema
>;
