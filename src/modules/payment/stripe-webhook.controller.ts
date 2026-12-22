import type { RequestHandler } from "express";
import { getStripe } from "../../config/stripe.js";
import { stripeWebhookService } from "./stripe-webhook.service.js";

export const stripeWebhookController: RequestHandler = async (
  req,
  res
) => {
  const signature = req.headers["stripe-signature"];
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!webhookSecret) {
    console.error("STRIPE_WEBHOOK_SECRET is not configured.");
    res.status(500).json({
      success: false,
      message: "Webhook configuration error.",
    });
    return;
  }

  if (typeof signature !== "string") {
    res.status(400).json({
      success: false,
      message: "Missing Stripe signature.",
    });
    return;
  }

  let event;

  try {
    const stripe = getStripe();

    event = stripe.webhooks.constructEvent(
      req.body,
      signature,
      webhookSecret
    );
  } catch (error) {
    console.error(
      "Stripe webhook signature verification failed:",
      error instanceof Error ? error.message : error
    );

    res.status(400).json({
      success: false,
      message: "Invalid Stripe webhook signature.",
    });
    return;
  }

  try {
    await stripeWebhookService.handleStripeEvent(event);

    res.status(200).json({
      success: true,
      received: true,
    });
  } catch (error) {
    console.error(
      "Stripe webhook processing failed:",
      error instanceof Error ? error.message : error
    );

    // A 500 response allows Stripe to retry the event.
    res.status(500).json({
      success: false,
      message: "Webhook processing failed. Stripe may retry this event.",
    });
  }
};
