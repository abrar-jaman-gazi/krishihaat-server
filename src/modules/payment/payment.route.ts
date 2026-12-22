import { Router } from "express";

import { paymentController } from "./payment.controller.js";

import {
  verifyToken,
  verifyUser,
  verifyAdmin,
} from "../../middlewares/auth.middleware.js";

const router = Router();

// Buyer payment history.
router.get(
  "/my-payments",
  verifyToken,
  verifyUser,
  paymentController.getBuyerPayments
);

// One payment belonging to the authenticated buyer.
router.get(
  "/my-payments/:id",
  verifyToken,
  verifyUser,
  paymentController.getBuyerPaymentById
);

// Administrator payment history.
router.get(
  "/admin/all",
  verifyToken,
  verifyAdmin,
  paymentController.getAllPayments
);

export default router;
