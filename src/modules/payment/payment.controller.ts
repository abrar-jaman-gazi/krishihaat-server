import type { RequestHandler } from "express";

import { paymentService } from "./payment.service.js";
import AppError from "../../utils/AppError.js";
import catchAsync from "../../utils/catchAsync.js";
import sendResponse from "../../utils/sendResponse.js";

const getUserId = (req: Parameters<RequestHandler>[0]): string => {
  if (!req.authUser) {
    throw new AppError("Authentication required.", 401);
  }

  return req.authUser.id;
};

const getQuery = (query: Record<string, unknown>) => {
  const page = Number(query.page ?? 1);
  const limit = Number(query.limit ?? 9);

  if (
    !Number.isInteger(page) ||
    page < 1 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50
  ) {
    throw new AppError(
      "Page must be a positive integer and limit must be between 1 and 50.",
      400
    );
  }

  return { page, limit };
};

const getId = (id: string | string[] | undefined): string => {
  if (typeof id !== "string" || !id.trim()) {
    throw new AppError("Invalid payment ID.", 400);
  }

  return id;
};

// GET /api/payments/my-payments
const getBuyerPayments: RequestHandler = catchAsync(
  async (req, res) => {
    const result = await paymentService.getBuyerPayments(
      getUserId(req),
      getQuery(req.query as Record<string, unknown>)
    );

    sendResponse(res, {
      success: true,
      statusCode: 200,
      message: "Your payments retrieved successfully.",
      data: result.payments,
      meta: result.meta,
    });
  }
);

// GET /api/payments/my-payments/:id
const getBuyerPaymentById: RequestHandler = catchAsync(
  async (req, res) => {
    const payment = await paymentService.getBuyerPaymentById(
      getId(req.params.id),
      getUserId(req)
    );

    sendResponse(res, {
      success: true,
      statusCode: 200,
      message: "Payment retrieved successfully.",
      data: payment,
    });
  }
);

// GET /api/payments/admin/all
const getAllPayments: RequestHandler = catchAsync(
  async (req, res) => {
    const result = await paymentService.getAllPayments(
      getQuery(req.query as Record<string, unknown>)
    );

    sendResponse(res, {
      success: true,
      statusCode: 200,
      message: "All payments retrieved successfully.",
      data: result.payments,
      meta: result.meta,
    });
  }
);

export const paymentController = {
  getBuyerPayments,
  getBuyerPaymentById,
  getAllPayments,
};
