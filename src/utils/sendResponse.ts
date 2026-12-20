
import type { Response } from "express";

interface SendResponseOptions<T> {
  success: boolean;
  statusCode: number;
  message: string;
  data?: T;
  meta?: Record<string, unknown>;
}

const sendResponse = <T>(
  res: Response,
  options: SendResponseOptions<T>
): Response => {
  const responseBody: Record<string, unknown> = {
    success: options.success,
    message: options.message,
  };

  if (options.data !== undefined) {
    responseBody.data = options.data;
  }

  if (options.meta !== undefined) {
    responseBody.meta = options.meta;
  }

  return res.status(options.statusCode).json(responseBody);
};

export default sendResponse;
