import type { RequestHandler } from "express";

import { batchService } from "./batch.service.js";
import {
  createBatchSchema,
  updateBatchSchema,
  batchListQuerySchema,
} from "./batch.validation.js";

import AppError from "../../utils/AppError.js";
import catchAsync from "../../utils/catchAsync.js";
import sendResponse from "../../utils/sendResponse.js";

const getId = (id: string | string[] | undefined): string => {
  if (typeof id !== "string" || !id.trim()) {
    throw new AppError("Invalid batch ID.", 400);
  }

  return id;
};

const getOperatorId = (
  req: Parameters<RequestHandler>[0]
): string => {
  if (!req.authUser || req.authUser.role !== "operator") {
    throw new AppError("Operator authentication required.", 401);
  }

  return req.authUser.id;
};

const parseListQuery = (query: unknown) => {
  const validation = batchListQuerySchema.safeParse(query);

  if (!validation.success) {
    throw new AppError(
      validation.error.issues.map((issue) => issue.message).join(", "),
      400
    );
  }

  return validation.data;
};

const getAllBatches: RequestHandler = catchAsync(
  async (req, res) => {
    const result = await batchService.getAllBatches(
      parseListQuery(req.query)
    );

    sendResponse(res, {
      success: true,
      statusCode: 200,
      message: "Harvest batches retrieved successfully.",
      data: result.batches,
      meta: result.meta,
    });
  }
);

const getAllBatchesForAdmin: RequestHandler = catchAsync(
  async (req, res) => {
    const result = await batchService.getAllBatchesForAdmin(
      parseListQuery(req.query)
    );

    sendResponse(res, {
      success: true,
      statusCode: 200,
      message: "All batches retrieved successfully.",
      data: result.batches,
      meta: result.meta,
    });
  }
);

const getOperatorBatches: RequestHandler = catchAsync(
  async (req, res) => {
    const result = await batchService.getOperatorBatches(
      getOperatorId(req),
      parseListQuery(req.query)
    );

    sendResponse(res, {
      success: true,
      statusCode: 200,
      message: "Your batches retrieved successfully.",
      data: result.batches,
      meta: result.meta,
    });
  }
);

const getBatchById: RequestHandler = catchAsync(
  async (req, res) => {
    const batch = await batchService.getBatchById(
      getId(req.params.id)
    );

    sendResponse(res, {
      success: true,
      statusCode: 200,
      message: "Batch retrieved successfully.",
      data: batch,
    });
  }
);

const createBatch: RequestHandler = catchAsync(
  async (req, res) => {
    const validation = createBatchSchema.safeParse(req.body);

    if (!validation.success) {
      throw new AppError(
        validation.error.issues.map((issue) => issue.message).join(", "),
        400
      );
    }

    const batch = await batchService.createBatch(
      getOperatorId(req),
      validation.data
    );

    sendResponse(res, {
      success: true,
      statusCode: 201,
      message: "Harvest batch created successfully.",
      data: batch,
    });
  }
);

const updateBatch: RequestHandler = catchAsync(
  async (req, res) => {
    const validation = updateBatchSchema.safeParse(req.body);

    if (!validation.success) {
      throw new AppError(
        validation.error.issues.map((issue) => issue.message).join(", "),
        400
      );
    }

    const batch = await batchService.updateBatch(
      getId(req.params.id),
      getOperatorId(req),
      validation.data
    );

    sendResponse(res, {
      success: true,
      statusCode: 200,
      message: "Harvest batch updated successfully.",
      data: batch,
    });
  }
);

const cancelBatch: RequestHandler = catchAsync(
  async (req, res) => {
    const batch = await batchService.cancelBatch(
      getId(req.params.id),
      getOperatorId(req)
    );

    sendResponse(res, {
      success: true,
      statusCode: 200,
      message: "Harvest batch cancelled successfully.",
      data: batch,
    });
  }
);

export const batchController = {
  getAllBatches,
  getAllBatchesForAdmin,
  getOperatorBatches,
  getBatchById,
  createBatch,
  updateBatch,
  cancelBatch,
};
