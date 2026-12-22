
import { Router } from "express";

import { orderController } from "./order.controller.js";

import {
  verifyToken,
  verifyUser,
  verifyOperator,
  verifyVerifiedOperator,
  verifyAdmin,
} from "../../middlewares/auth.middleware.js";

const router = Router();

// Buyer routes.
router.post(
  "/",
  verifyToken,
  verifyUser,
  orderController.createOrder
);

router.get(
  "/my-orders",
  verifyToken,
  verifyUser,
  orderController.getBuyerOrders
);

router.get(
  "/my-orders/:id",
  verifyToken,
  verifyUser,
  orderController.getBuyerOrderById
);

// Buyers can cancel only their own orders.
router.post(
  "/my-orders/:id/cancel",
  verifyToken,
  verifyUser,
  orderController.cancelBuyerOrder
);

// Operator routes.
router.get(
  "/operator/orders",
  verifyToken,
  verifyOperator,
  orderController.getOperatorOrders
);

// Only verified operators can complete orders from their own batches.
router.patch(
  "/operator/orders/:id/complete",
  verifyToken,
  verifyVerifiedOperator,
  orderController.completeOperatorOrder
);

// Administrator routes.
router.get(
  "/admin/all",
  verifyToken,
  verifyAdmin,
  orderController.getAllOrders
);

export default router;
