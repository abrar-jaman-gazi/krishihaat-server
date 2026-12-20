
import type { RequestHandler } from "express";
import mongoose from "mongoose";
import { fromNodeHeaders } from "better-auth/node";

import auth from "../config/auth.js";
import User from "../modules/user/user.model.js";
import AppError from "../utils/AppError.js";
import catchAsync from "../utils/catchAsync.js";
import type { UserRole } from "../modules/user/user.interface.js";

// 1. Verify the BetterAuth session and load the current user from MongoDB.
export const verifyToken: RequestHandler = catchAsync(
  async (req, _res, next) => {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!session) {
      return next(new AppError("You are not authenticated. Please log in.", 401));
    }

    const userId = session.user.id;

    if (!mongoose.isValidObjectId(userId)) {
      return next(new AppError("Invalid user session.", 401));
    }

    // Always retrieve the latest role and account status from MongoDB.
    const user = await User.findById(userId).select(
      "name email role isVerified status"
    );

    if (!user) {
      return next(new AppError("User account not found.", 401));
    }

    if (user.status !== "active") {
      return next(new AppError("Your account has been suspended.", 403));
    }

    // Attach trusted database information to the request.
    req.authUser = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      isVerified: user.isVerified,
      status: user.status,
    };

    next();
  }
);

// 2. Reusable role-based authorization.
const allowRoles = (...allowedRoles: UserRole[]): RequestHandler => {
  return (req, _res, next) => {
    if (!req.authUser) {
      return next(new AppError("Authentication required.", 401));
    }

    if (!allowedRoles.includes(req.authUser.role)) {
      return next(
        new AppError("You do not have permission to access this resource.", 403)
      );
    }

    next();
  };
};

// 3. Buyer-only access.
export const verifyUser: RequestHandler = allowRoles("user");

// 4. Operator-only access.
export const verifyOperator: RequestHandler = allowRoles("operator");

// 5. Admin-only access.
export const verifyAdmin: RequestHandler = allowRoles("admin");

// 6. Only verified and active operators can access protected operations.
export const verifyVerifiedOperator: RequestHandler = (
  req,
  _res,
  next
) => {
  if (!req.authUser) {
    return next(new AppError("Authentication required.", 401));
  }

  if (req.authUser.role !== "operator") {
    return next(
      new AppError("Only operators can access this resource.", 403)
    );
  }

  if (!req.authUser.isVerified) {
    return next(
      new AppError(
        "Your operator account must be verified by an administrator.",
        403
      )
    );
  }

  if (req.authUser.status !== "active") {
    return next(new AppError("Your account is suspended.", 403));
  }

  next();
};
