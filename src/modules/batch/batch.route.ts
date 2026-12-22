import { Router } from "express";

import { batchController } from "./batch.controller.js";

import {
  verifyToken,
  verifyAdmin,
  verifyVerifiedOperator,
} from "../../middlewares/auth.middleware.js";

const router = Router();

// Public routes
router.get("/", batchController.getAllBatches);
router.get("/:id", batchController.getBatchById);

// Admin route
router.get(
  "/admin/all",
  verifyToken,
  verifyAdmin,
  batchController.getAllBatchesForAdmin
);

// Verified operator routes
router.get(
  "/operator/my-batches",
  verifyToken,
  verifyVerifiedOperator,
  batchController.getOperatorBatches
);

router.post(
  "/",
  verifyToken,
  verifyVerifiedOperator,
  batchController.createBatch
);

router.patch(
  "/:id",
  verifyToken,
  verifyVerifiedOperator,
  batchController.updateBatch
);

router.patch(
  "/:id/cancel",
  verifyToken,
  verifyVerifiedOperator,
  batchController.cancelBatch
);

export default router;
