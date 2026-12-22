
import mongoose from "mongoose";

import User from "./user.model.js";
import AppError from "../../utils/AppError.js";

import type { UpdateProfileInput } from "./user.validation.js";

const getMyProfile = async (userId: string) => {
  if (!mongoose.isValidObjectId(userId)) {
    throw new AppError("Invalid user ID.", 400);
  }

  const user = await User.findById(userId).select(
    "name email image role phone district address farmName farmDescription isVerified status createdAt updatedAt"
  );

  if (!user) {
    throw new AppError("User profile not found.", 404);
  }

  return user;
};

const updateMyProfile = async (
  userId: string,
  input: UpdateProfileInput
) => {
  if (!mongoose.isValidObjectId(userId)) {
    throw new AppError("Invalid user ID.", 400);
  }

  const user = await User.findById(userId);

  if (!user) {
    throw new AppError("User profile not found.", 404);
  }

  user.name = input.name;

  if (input.image !== undefined) {
    user.image = input.image || undefined;
  }

  if (input.phone !== undefined) {
    user.phone = input.phone || undefined;
  }

  if (input.district !== undefined) {
    user.district = input.district || undefined;
  }

  if (input.address !== undefined) {
    user.address = input.address || undefined;
  }

  // Only operators can update their farm name.
  if (user.role === "operator" && input.farmName !== undefined) {
    user.farmName = input.farmName || undefined;
  }

  await user.save();

  return getMyProfile(userId);
};

export const userService = {
  getMyProfile,
  updateMyProfile,
};
