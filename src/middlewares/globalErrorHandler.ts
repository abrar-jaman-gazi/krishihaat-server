
import type { ErrorRequestHandler } from "express";
import AppError from "../utils/AppError.js";

const globalErrorHandler: ErrorRequestHandler = (
  error,
  _req,
  res,
  _next
) => {
  const isDevelopment = process.env.NODE_ENV === "development";

  let statusCode = 500;
  let message = "Internal Server Error";

  if (error instanceof AppError) {
    statusCode = error.statusCode;
    message = error.message;
  } else {
    // Log unexpected errors for debugging.
    console.error("Unexpected API Error:", error);
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(isDevelopment &&
      error instanceof Error && {
        stack: error.stack,
      }),
  });
};

export default globalErrorHandler;
