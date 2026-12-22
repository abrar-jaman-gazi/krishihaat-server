
import type { RequestHandler } from "express";

import { orderService } from "./order.service.js";
import {
  createOrderSchema,
  orderListQuerySchema,
} from "./order.validation.js";

import AppError from "../../utils/AppError.js";
import catchAsync from "../../utils/catchAsync.js";
import sendResponse from "../../utils/sendResponse.js";

const getUserId = (
  req: Parameters<RequestHandler>[0]
): string => {
  if (!req.authUser) {
    throw new AppError("Authentication required.", 401);
  }

  return req.authUser.id;
};

const getId = (id: string | string[] | undefined): string => {
  if (typeof id !== "string" || !id.trim()) {
    throw new AppError("Invalid order ID.", 400);
  }

  return id;
};

const parseQuery = (query: unknown) => {
  const validation = orderListQuerySchema.safeParse(query);

  if (!validation.success) {
    throw new AppError(
      validation.error.issues.map((issue) => issue.message).join(", "),
      400
    );
  }

  return validation.data;
};

// Create an order and Stripe Checkout session.
const createOrder: RequestHandler = catchAsync(
  async (req, res) => {
    const validation = createOrderSchema.safeParse(req.body);

    if (!validation.success) {
      throw new AppError(
        validation.error.issues.map((issue) => issue.message).join(", "),
        400
      );
    }

    const result = await orderService.createOrder(
      getUserId(req),
      validation.data
    );

    sendResponse(res, {
      success: true,
      statusCode: 201,
      message: "Order created. Continue to checkout to complete payment.",
      data: result,
    });
  }
);

// Get the authenticated buyer's orders.
const getBuyerOrders: RequestHandler = catchAsync(
  async (req, res) => {
    const result = await orderService.getBuyerOrders(
      getUserId(req),
      parseQuery(req.query)
    );

    sendResponse(res, {
      success: true,
      statusCode: 200,
      message: "Your orders retrieved successfully.",
      data: result.orders,
      meta: result.meta,
    });
  }
);

// Get one order belonging to the authenticated buyer.
const getBuyerOrderById: RequestHandler = catchAsync(
  async (req, res) => {
    const order = await orderService.getBuyerOrderById(
      getId(req.params.id),
      getUserId(req)
    );

    sendResponse(res, {
      success: true,
      statusCode: 200,
      message: "Order retrieved successfully.",
      data: order,
    });
  }
);

// Cancel one order belonging to the authenticated buyer.
const cancelBuyerOrder: RequestHandler = catchAsync(
  async (req, res) => {
    const result = await orderService.cancelBuyerOrder(
      getId(req.params.id),
      getUserId(req)
    );

    sendResponse(res, {
      success: true,
      statusCode: 200,
      message: result.message,
      data: result,
    });
  }
);

// Get orders belonging to the authenticated operator's batches.
const getOperatorOrders: RequestHandler = catchAsync(
  async (req, res) => {
    const result = await orderService.getOperatorOrders(
      getUserId(req),
      parseQuery(req.query)
    );

    sendResponse(res, {
      success: true,
      statusCode: 200,
      message: "Operator orders retrieved successfully.",
      data: result.orders,
      meta: result.meta,
    });
  }
);

// Mark one of the operator's paid orders as completed.
const completeOperatorOrder: RequestHandler = catchAsync(
  async (req, res) => {
    const order = await orderService.completeOperatorOrder(
      getId(req.params.id),
      getUserId(req)
    );

    sendResponse(res, {
      success: true,
      statusCode: 200,
      message: "Order marked as completed successfully.",
      data: order,
    });
  }
);

// Get all orders for administrators.
const getAllOrders: RequestHandler = catchAsync(
  async (req, res) => {
    const result = await orderService.getAllOrders(
      parseQuery(req.query)
    );

    sendResponse(res, {
      success: true,
      statusCode: 200,
      message: "All orders retrieved successfully.",
      data: result.orders,
      meta: result.meta,
    });
  }
);

export const orderController = {
  createOrder,
  getBuyerOrders,
  getBuyerOrderById,
  cancelBuyerOrder,
  getOperatorOrders,
  completeOperatorOrder,
  getAllOrders,
};
