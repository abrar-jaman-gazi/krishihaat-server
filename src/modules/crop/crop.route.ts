
import { Router } from "express";

import { cropController } from "./crop.controller.js";
import {
  verifyToken,
  verifyAdmin,
} from "../../middlewares/auth.middleware.js";

const router = Router();

// Public routes
router.get("/", cropController.getAllCrops);

// Admin-only: get all crops, including inactive crops.
// Keep this route before "/:id".
router.get(
  "/admin/all",
  verifyToken,
  verifyAdmin,
  cropController.getAllCropsForAdmin
);

router.get("/:id", cropController.getCropById);

// Admin-only routes
router.post(
  "/",
  verifyToken,
  verifyAdmin,
  cropController.createCrop
);

router.patch(
  "/:id",
  verifyToken,
  verifyAdmin,
  cropController.updateCrop
);

router.patch(
  "/:id/status",
  verifyToken,
  verifyAdmin,
  cropController.updateCropStatus
);

router.delete(
  "/:id",
  verifyToken,
  verifyAdmin,
  cropController.deleteCrop
);

export default router;
