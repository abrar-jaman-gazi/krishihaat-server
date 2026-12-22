
import type { Request, Response } from "express";
import catchAsync from "../../utils/catchAsync.js";
import AppError from "../../utils/AppError.js";
import {
  getAllUsers,
  getPendingOperators,
  verifyOperator,
  updateUserStatus,
} from "./admin.service.js";

export const getUsers = catchAsync(
  async (req: Request, res: Response) => {
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 10;

    const result = await getAllUsers({
      page,
      limit,
      role:
        typeof req.query.role === "string"
          ? req.query.role
          : undefined,
      status:
        typeof req.query.status === "string"
          ? req.query.status
          : undefined,
      search:
        typeof req.query.search === "string"
          ? req.query.search
          : undefined,
    });

    res.status(200).json({
      success: true,
      message: "Users retrieved successfully.",
      data: result.users,
      meta: result.pagination,
    });
  }
);

export const getPendingOperatorsList = catchAsync(
  async (_req: Request, res: Response) => {
    const operators = await getPendingOperators();

    res.status(200).json({
      success: true,
      message: "Pending operators retrieved successfully.",
      data: operators,
    });
  }
);

export const approveOperator = catchAsync(
  async (req: Request, res: Response) => {
    const operator = await verifyOperator(String(req.params.id));

    res.status(200).json({
      success: true,
      message: "Operator verified successfully.",
      data: operator,
    });
  }
);

export const changeUserStatus = catchAsync(
  async (req: Request, res: Response) => {
    const { status } = req.body;

    if (status !== "active" && status !== "suspended") {
      throw new AppError(
        "Status must be either active or suspended.",
        400
      );
    }

    if (!req.authUser) {
      throw new AppError("Authentication required.", 401);
    }

    const user = await updateUserStatus(
      String(req.params.id),
      status,
      req.authUser.id
    );

    res.status(200).json({
      success: true,
      message: `User account ${status} successfully.`,
      data: user,
    });
  }
);
