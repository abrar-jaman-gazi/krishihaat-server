
import mongoose from "mongoose";

import Crop from "./crop.model.js";
import Batch from "../batch/batch.model.js";
import AppError from "../../utils/AppError.js";

import type {
  CropCategory,
  CropUnit,
} from "./crop.interface.js";

interface CreateCropInput {
  name: string;
  category: CropCategory;
  description: string;
  image?: string;
  unit: CropUnit;
}

interface UpdateCropInput {
  name?: string;
  category?: CropCategory;
  description?: string;
  image?: string;
  unit?: CropUnit;
  isActive?: boolean;
}

const createSlug = (name: string): string =>
  name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const handleDuplicateKeyError = (error: unknown): never => {
  if (
    error instanceof mongoose.mongo.MongoServerError &&
    error.code === 11000
  ) {
    throw new AppError(
      "A crop with this name or slug already exists.",
      409
    );
  }

  throw error;
};

// Get all active crops for public users.
const getAllCrops = async () => {
  return Crop.find({ isActive: true }).sort({ name: 1 });
};

// Admin: get all crops, including inactive crops.
const getAllCropsForAdmin = async () => {
  return Crop.find().sort({ createdAt: -1 });
};

// Get one active crop by ID.
const getCropById = async (id: string) => {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError("Invalid crop ID.", 400);
  }

  const crop = await Crop.findOne({
    _id: id,
    isActive: true,
  });

  if (!crop) {
    throw new AppError("Crop not found.", 404);
  }

  return crop;
};

// Admin: create a new crop.
const createCrop = async (payload: CreateCropInput) => {
  const slug = createSlug(payload.name);

  if (!slug) {
    throw new AppError(
      "Crop name cannot generate a valid slug.",
      400
    );
  }

  try {
    return await Crop.create({
      ...payload,
      slug,
      image: payload.image || undefined,
      unit: payload.unit || "kg",
      isActive: true,
    });
  } catch (error) {
    handleDuplicateKeyError(error);
  }
};

// Admin: update crop information.
const updateCrop = async (
  id: string,
  payload: UpdateCropInput
) => {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError("Invalid crop ID.", 400);
  }

  const crop = await Crop.findById(id);

  if (!crop) {
    throw new AppError("Crop not found.", 404);
  }

  if (payload.name !== undefined) {
    const newSlug = createSlug(payload.name);

    if (!newSlug) {
      throw new AppError(
        "Crop name cannot generate a valid slug.",
        400
      );
    }

    crop.name = payload.name;
    crop.slug = newSlug;
  }

  if (payload.category !== undefined) {
    crop.category = payload.category;
  }

  if (payload.description !== undefined) {
    crop.description = payload.description;
  }

  if (payload.image !== undefined) {
    crop.image = payload.image || undefined;
  }

  if (payload.unit !== undefined) {
    crop.unit = payload.unit;
  }

  if (payload.isActive !== undefined) {
    crop.isActive = payload.isActive;
  }

  try {
    await crop.save();
    return crop;
  } catch (error) {
    handleDuplicateKeyError(error);
  }
};

// Admin: activate or deactivate a crop.
const updateCropStatus = async (
  id: string,
  isActive: boolean
) => {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError("Invalid crop ID.", 400);
  }

  const crop = await Crop.findByIdAndUpdate(
    id,
    { isActive },
    { new: true, runValidators: true }
  );

  if (!crop) {
    throw new AppError("Crop not found.", 404);
  }

  return crop;
};

// Admin: delete only if no batch references this crop.
const deleteCrop = async (id: string) => {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError("Invalid crop ID.", 400);
  }

  const crop = await Crop.findById(id);

  if (!crop) {
    throw new AppError("Crop not found.", 404);
  }

  const existingBatch = await Batch.exists({
    cropId: crop._id,
  });

  if (existingBatch) {
    throw new AppError(
      "This crop is already used by a harvest batch. Deactivate it instead.",
      409
    );
  }

  await Crop.findByIdAndDelete(id);

  return null;
};

export const cropService = {
  getAllCrops,
  getAllCropsForAdmin,
  getCropById,
  createCrop,
  updateCrop,
  updateCropStatus,
  deleteCrop,
};
