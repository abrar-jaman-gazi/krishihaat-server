
import { Router } from "express";

import { userController } from "./user.controller.js";
import { verifyToken } from "../../middlewares/auth.middleware.js";

const router = Router();

router.get("/me", verifyToken, userController.getMyProfile);

router.patch("/me", verifyToken, userController.updateMyProfile);

export default router;
