
import type { RequestHandler } from "express";

import { userService } from "./user.service.js";
import { updateProfileSchema } from "./user.validation.js";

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

const getMyProfile: RequestHandler = catchAsync(
  async (req, res) => {
    const profile = await userService.getMyProfile(
      getUserId(req)
    );

    sendResponse(res, {
      success: true,
      statusCode: 200,
      message: "Profile retrieved successfully.",
      data: profile,
    });
  }
);

const updateMyProfile: RequestHandler = catchAsync(
  async (req, res) => {
    const validation = updateProfileSchema.safeParse(req.body);

    if (!validation.success) {
      throw new AppError(
        validation.error.issues
          .map((issue) => issue.message)
          .join(", "),
        400
      );
    }

    const profile = await userService.updateMyProfile(
      getUserId(req),
      validation.data
    );

    sendResponse(res, {
      success: true,
      statusCode: 200,
      message: "Profile updated successfully.",
      data: profile,
    });
  }
);

export const userController = {
  getMyProfile,
  updateMyProfile,
};
