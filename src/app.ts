
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { toNodeHandler } from "better-auth/node";

import auth from "./config/auth.js";
import globalErrorHandler from "./middlewares/globalErrorHandler.js";
import cropRouter from "./modules/crop/crop.route.js";
import batchRouter from "./modules/batch/batch.route.js";
import orderRouter from "./modules/order/order.route.js";
import paymentRouter from "./modules/payment/payment.route.js";
import { stripeWebhookController } from "./modules/payment/stripe-webhook.controller.js";
import adminRouter from "./modules/admin/admin.route.js";
import userRouter from "./modules/user/user.route.js";
import aiRouter from "./modules/ai/ai.route.js";

const app = express();

// Security middleware
app.use(helmet());

// CORS configuration
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    credentials: true,
  })
);

// HTTP request logging
app.use(morgan("dev"));

// BetterAuth must be mounted before express.json()
app.all("/api/auth/*splat", toNodeHandler(auth));

// Stripe requires the original raw body for signature verification.
app.post(
  "/api/payments/webhook",
  express.raw({ type: "application/json" }),
  stripeWebhookController
);

// Body parsing for the remaining API routes
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

// API welcome route
app.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to KrishiHaat API",
    version: "1.0.0",
  });
});

// Health check
app.get("/api/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "KrishiHaat server is healthy",
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || "development",
  });
});

// API routes
app.use("/api/crops", cropRouter);
app.use("/api/batches", batchRouter);
app.use("/api/orders", orderRouter);
app.use("/api/payments", paymentRouter);
app.use("/api/admin", adminRouter);
app.use("/api/users", userRouter);
app.use("/api/ai", aiRouter);

// Handle unknown routes
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: "API route not found",
  });
});

// Global error handler
app.use(globalErrorHandler);

export default app;
