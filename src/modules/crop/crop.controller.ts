
import type { RequestHandler } from "express";

import { cropService } from "./crop.service.js";
import {
  createCropSchema,
  updateCropSchema,
  updateCropStatusSchema,
} from "./crop.validation.js";

import AppError from "../../utils/AppError.js";
import catchAsync from "../../utils/catchAsync.js";
import sendResponse from "../../utils/sendResponse.js";

// Safely extract a single ID from Express route parameters.
const getCropId = (id: string | string[] | undefined): string => {
  if (typeof id !== "string" || !id.trim()) {
    throw new AppError("Invalid crop ID.", 400);
  }

  return id;
};

// Get all active crops.
const getAllCrops: RequestHandler = catchAsync(
  async (_req, res) => {
    const crops = await cropService.getAllCrops();

    sendResponse(res, {
      success: true,
      statusCode: 200,
      message: "Crops retrieved successfully.",
      data: crops,
    });
  }
);

// Admin: get all crops, including inactive crops.
const getAllCropsForAdmin: RequestHandler = catchAsync(
  async (_req, res) => {
    const crops = await cropService.getAllCropsForAdmin();

    sendResponse(res, {
      success: true,
      statusCode: 200,
      message: "All crops retrieved successfully.",
      data: crops,
    });
  }
);

// Get a single crop.
const getCropById: RequestHandler = catchAsync(
  async (req, res) => {
    const crop = await cropService.getCropById(
      getCropId(req.params.id)
    );

    sendResponse(res, {
      success: true,
      statusCode: 200,
      message: "Crop retrieved successfully.",
      data: crop,
    });
  }
);

// Create a crop.
const createCrop: RequestHandler = catchAsync(
  async (req, res) => {
    const validation = createCropSchema.safeParse(req.body);

    if (!validation.success) {
      throw new AppError(
        validation.error.issues
          .map((issue) => issue.message)
          .join(", "),
        400
      );
    }

    const crop = await cropService.createCrop(validation.data);

    sendResponse(res, {
      success: true,
      statusCode: 201,
      message: "Crop created successfully.",
      data: crop,
    });
  }
);

// Update crop information.
const updateCrop: RequestHandler = catchAsync(
  async (req, res) => {
    const validation = updateCropSchema.safeParse(req.body);

    if (!validation.success) {
      throw new AppError(
        validation.error.issues
          .map((issue) => issue.message)
          .join(", "),
        400
      );
    }

    const crop = await cropService.updateCrop(
      getCropId(req.params.id),
      validation.data
    );

    sendResponse(res, {
      success: true,
      statusCode: 200,
      message: "Crop updated successfully.",
      data: crop,
    });
  }
);

// Activate or deactivate a crop.
const updateCropStatus: RequestHandler = catchAsync(
  async (req, res) => {
    const validation = updateCropStatusSchema.safeParse(req.body);

    if (!validation.success) {
      throw new AppError(
        validation.error.issues
          .map((issue) => issue.message)
          .join(", "),
        400
      );
    }

    const crop = await cropService.updateCropStatus(
      getCropId(req.params.id),
      validation.data.isActive
    );

    sendResponse(res, {
      success: true,
      statusCode: 200,
      message: `Crop ${
        crop.isActive ? "activated" : "deactivated"
      } successfully.`,
      data: crop,
    });
  }
);

// Delete a crop.
const deleteCrop: RequestHandler = catchAsync(
  async (req, res) => {
    await cropService.deleteCrop(getCropId(req.params.id));

    sendResponse(res, {
      success: true,
      statusCode: 200,
      message: "Crop deleted successfully.",
    });
  }
);

export const cropController = {
  getAllCrops,
  getAllCropsForAdmin,
  getCropById,
  createCrop,
  updateCrop,
  updateCropStatus,
  deleteCrop,
};
