import mongoose from "mongoose";

import Batch from "./batch.model.js";
import Crop from "../crop/crop.model.js";
import AppError from "../../utils/AppError.js";

import type { IBatch } from "./batch.interface.js";

interface CreateBatchInput {
  cropId: string;
  title: string;
  description: string;
  harvestDate: Date;
  totalKg: number;
  minOrderKg: number;
  pricePerKg: number;
  image?: string;
  district: string;
  location: string;
}

interface UpdateBatchInput {
  title?: string;
  description?: string;
  harvestDate?: Date;
  totalKg?: number;
  minOrderKg?: number;
  pricePerKg?: number;
  image?: string;
  district?: string;
  location?: string;
}

interface BatchQuery {
  search?: string;
  cropId?: string;
  district?: string;
  minPrice?: number;
  maxPrice?: number;
  status?: string;
  sort?: string;
  page: number;
  limit: number;
}

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const validateId = (id: string): void => {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError("Invalid batch ID.", 400);
  }
};

const getBatchList = async (
  query: BatchQuery,
  options: {
    operatorId?: string;
    includeAllStatuses?: boolean;
  } = {}
) => {
  const filter: Record<string, any> = {};

  if (options.operatorId) {
    filter.operatorId = new mongoose.Types.ObjectId(options.operatorId);
  }

  if (!options.includeAllStatuses) {
    filter.status = query.status || "open";
  } else if (query.status) {
    filter.status = query.status;
  }

  if (query.cropId) {
    filter.cropId = new mongoose.Types.ObjectId(query.cropId);
  }

  if (query.district) {
    filter.district = {
      $regex: escapeRegex(query.district),
      $options: "i",
    };
  }

  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    filter.pricePerKg = {};

    if (query.minPrice !== undefined) {
      filter.pricePerKg.$gte = query.minPrice;
    }

    if (query.maxPrice !== undefined) {
      filter.pricePerKg.$lte = query.maxPrice;
    }
  }

  if (query.search) {
    const searchRegex = new RegExp(escapeRegex(query.search), "i");

    filter.$or = [
      { title: searchRegex },
      { description: searchRegex },
      { district: searchRegex },
      { location: searchRegex },
    ];
  }

  const sortOptions: Record<string, Record<string, 1 | -1>> = {
    newest: { createdAt: -1 },
    oldest: { createdAt: 1 },
    price_asc: { pricePerKg: 1 },
    price_desc: { pricePerKg: -1 },
    harvest_asc: { harvestDate: 1 },
    harvest_desc: { harvestDate: -1 },
  };

  const page = query.page;
  const limit = query.limit;
  const skip = (page - 1) * limit;

  const [batches, total] = await Promise.all([
    Batch.find(filter)
      .populate("cropId", "name slug category image")
      .populate("operatorId", "name farmName district image")
      .sort(sortOptions[query.sort || "newest"])
      .skip(skip)
      .limit(limit),

    Batch.countDocuments(filter),
  ]);

  return {
    batches,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page < Math.ceil(total / limit),
      hasPreviousPage: page > 1,
    },
  };
};

const getAllBatches = async (query: BatchQuery) => {
  return getBatchList(query);
};

const getAllBatchesForAdmin = async (query: BatchQuery) => {
  return getBatchList(query, { includeAllStatuses: true });
};

const getOperatorBatches = async (
  operatorId: string,
  query: BatchQuery
) => {
  return getBatchList(query, { operatorId });
};

const getBatchById = async (id: string) => {
  validateId(id);

  const batch = await Batch.findOne({
    _id: id,
    status: { $ne: "cancelled" },
  })
    .populate("cropId", "name slug category image")
    .populate("operatorId", "name farmName district image");

  if (!batch) {
    throw new AppError("Batch not found.", 404);
  }

  return batch;
};

const createBatch = async (
  operatorId: string,
  payload: CreateBatchInput
) => {
  if (!mongoose.isValidObjectId(payload.cropId)) {
    throw new AppError("Invalid crop ID.", 400);
  }

  const crop = await Crop.findOne({
    _id: payload.cropId,
    isActive: true,
  });

  if (!crop) {
    throw new AppError("Selected crop is not available.", 404);
  }

  if (new Date(payload.harvestDate).getTime() <= Date.now()) {
    throw new AppError("Harvest date must be in the future.", 400);
  }

  if (payload.minOrderKg > payload.totalKg) {
    throw new AppError(
      "Minimum order cannot exceed total quantity.",
      400
    );
  }

  return Batch.create({
    ...payload,
    operatorId,
    image: payload.image || undefined,
    availableKg: payload.totalKg,
    soldKg: 0,
    status: "open",
  });
};

const updateBatch = async (
  batchId: string,
  operatorId: string,
  payload: UpdateBatchInput
) => {
  validateId(batchId);

  const batch = await Batch.findOne({
    _id: batchId,
    operatorId,
  });

  if (!batch) {
    throw new AppError("Batch not found.", 404);
  }

  if (batch.status !== "open") {
    throw new AppError("Only open batches can be updated.", 400);
  }

  const nextTotalKg = payload.totalKg ?? batch.totalKg;
  const nextMinOrderKg = payload.minOrderKg ?? batch.minOrderKg;

  if (nextTotalKg < batch.soldKg) {
    throw new AppError(
      "Total quantity cannot be less than the quantity already sold.",
      400
    );
  }

  if (nextMinOrderKg > nextTotalKg) {
    throw new AppError(
      "Minimum order cannot exceed total quantity.",
      400
    );
  }

  if (
    payload.harvestDate &&
    new Date(payload.harvestDate).getTime() <= Date.now()
  ) {
    throw new AppError("Harvest date must be in the future.", 400);
  }

  Object.assign(batch, payload);

  if (payload.image !== undefined) {
    batch.image = payload.image || undefined;
  }

  if (payload.totalKg !== undefined) {
    batch.availableKg = nextTotalKg - batch.soldKg;
  }

  await batch.save();

  return batch;
};

const cancelBatch = async (
  batchId: string,
  operatorId: string
) => {
  validateId(batchId);

  const batch = await Batch.findOne({
    _id: batchId,
    operatorId,
  });

  if (!batch) {
    throw new AppError("Batch not found.", 404);
  }

  if (batch.status !== "open") {
    throw new AppError("Only open batches can be cancelled.", 400);
  }

  if (batch.soldKg > 0) {
    throw new AppError(
      "This batch has sold quantities. Resolve the related orders and refunds before cancelling it.",
      409
    );
  }

  batch.status = "cancelled";
  batch.availableKg = 0;

  await batch.save();

  return batch;
};

export const batchService = {
  getAllBatches,
  getAllBatchesForAdmin,
  getOperatorBatches,
  getBatchById,
  createBatch,
  updateBatch,
  cancelBatch,
};
