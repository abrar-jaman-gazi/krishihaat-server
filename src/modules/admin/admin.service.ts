
import mongoose from "mongoose";
import User from "../user/user.model.js";
import AppError from "../../utils/AppError.js";

interface UserQuery {
  page?: number;
  limit?: number;
  role?: string;
  status?: string;
  search?: string;
}

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const getAllUsers = async (query: UserQuery) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));

  const filter: Record<string, unknown> = {};

  if (query.role) {
    if (!["user", "operator", "admin"].includes(query.role)) {
      throw new AppError("Invalid user role filter.", 400);
    }
    filter.role = query.role;
  }

  if (query.status) {
    if (!["active", "suspended"].includes(query.status)) {
      throw new AppError("Invalid account status filter.", 400);
    }
    filter.status = query.status;
  }

  if (query.search?.trim()) {
    const searchRegex = new RegExp(escapeRegex(query.search.trim()), "i");
    filter.$or = [
      { name: searchRegex },
      { email: searchRegex },
      { phone: searchRegex },
    ];
  }

  const [users, total] = await Promise.all([
    User.find(filter)
      .select("-__v")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  return {
    users,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

export const getPendingOperators = async () => {
  return User.find({
    role: "operator",
    isVerified: false,
  })
    .select("-__v")
    .sort({ createdAt: -1 })
    .lean();
};

export const verifyOperator = async (operatorId: string) => {
  if (!mongoose.isValidObjectId(operatorId)) {
    throw new AppError("Invalid operator ID.", 400);
  }

  const operator = await User.findOneAndUpdate(
    {
      _id: operatorId,
      role: "operator",
    },
    {
      $set: { isVerified: true },
    },
    {
      new: true,
      runValidators: true,
    }
  ).select("-__v");

  if (!operator) {
    throw new AppError("Operator not found.", 404);
  }

  return operator;
};

export const updateUserStatus = async (
  userId: string,
  status: "active" | "suspended",
  adminId: string
) => {
  if (!mongoose.isValidObjectId(userId)) {
    throw new AppError("Invalid user ID.", 400);
  }

  if (userId === adminId && status === "suspended") {
    throw new AppError("You cannot suspend your own account.", 400);
  }

  const user = await User.findByIdAndUpdate(
    userId,
    { $set: { status } },
    {
      new: true,
      runValidators: true,
    }
  ).select("-__v");

  if (!user) {
    throw new AppError("User not found.", 404);
  }

  return user;
};
