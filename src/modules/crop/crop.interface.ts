
export type CropCategory =
  | "vegetables"
  | "fruits"
  | "grains"
  | "spices"
  | "pulses"
  | "other";

export type CropUnit = "kg";

export interface ICrop {
  name: string;
  slug: string;
  category: CropCategory;
  description: string;
  image?: string;
  unit: CropUnit;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}
