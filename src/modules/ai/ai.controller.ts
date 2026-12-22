import type { RequestHandler } from "express";
import catchAsync from "../../utils/catchAsync.js";
import sendResponse from "../../utils/sendResponse.js";
import AppError from "../../utils/AppError.js";
import { aiService } from "./ai.service.js";
import { parseChatInput } from "./ai.validation.js";

const chat: RequestHandler = catchAsync(async (req, res) => {
  if (!req.authUser) {
    throw new AppError("Please log in to use the AI assistant.", 401);
  }

  const input = parseChatInput(req.body);
  const result = await aiService.chat(
    input,
    req.authUser.name,
    req.authUser.role
  );

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "AI response generated successfully.",
    data: result,
  });
});

export const aiController = { chat };
