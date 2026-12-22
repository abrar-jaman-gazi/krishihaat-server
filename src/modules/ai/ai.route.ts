import { Router } from "express";
import { verifyToken } from "../../middlewares/auth.middleware.js";
import { aiController } from "./ai.controller.js";

const router = Router();

// The assistant is available to authenticated buyers, operators, and admins.
router.post("/chat", verifyToken, aiController.chat);

export default router;
