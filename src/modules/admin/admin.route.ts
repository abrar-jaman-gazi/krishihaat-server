
import { Router } from "express";
import {
  verifyToken,
  verifyAdmin,
} from "../../middlewares/auth.middleware.js";

import {
  getUsers,
  getPendingOperatorsList,
  approveOperator,
  changeUserStatus,
} from "./admin.controller.js";

const adminRouter = Router();

// Every admin route requires authentication and admin authorization.
adminRouter.use(verifyToken, verifyAdmin);

// User management
adminRouter.get("/users", getUsers);

// Operator verification
adminRouter.get("/operators/pending", getPendingOperatorsList);
adminRouter.patch("/operators/:id/verify", approveOperator);

// Account suspension and reactivation
adminRouter.patch("/users/:id/status", changeUserStatus);

export default adminRouter;
