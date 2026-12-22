
import mongoose from "mongoose";
import type Stripe from "stripe";

import Order from "../order/order.model.js";
import Payment from "./payment.model.js";
import Batch from "../batch/batch.model.js";
import { getStripe } from "../../config/stripe.js";

type RefundReason = "stock_unavailable" | "buyer_cancellation";

type CheckoutOutcome =
  | "completed"
  | "stock_unavailable"
  | "buyer_cancellation"
  | "ignored";

const getPaymentIntentId = (
  paymentIntent: string | Stripe.PaymentIntent | null
): string | undefined => {
  if (!paymentIntent) return undefined;

  return typeof paymentIntent === "string"
    ? paymentIntent
    : paymentIntent.id;
};

const getRefundReason = (
  reason: string | undefined
): RefundReason | undefined => {
  if (reason === "stock_unavailable" || reason === "buyer_cancellation") {
    return reason;
  }

  return undefined;
};

/**
 * Finalizes a full Stripe refund.
 *
 * The payment update, order update, and inventory restoration happen
 * in one MongoDB transaction so that a retry cannot restore stock twice.
 */
const finalizeFullRefund = async (
  paymentId: string,
  orderId: string,
  refundId: string,
  refundedAmountMinor: number
): Promise<void> => {
  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const [payment, order] = await Promise.all([
        Payment.findById(paymentId).session(session),
        Order.findById(orderId).session(session),
      ]);

      if (!payment || !order) {
        throw new Error(
          "The order or payment record was not found during refund reconciliation."
        );
      }

      if (payment.orderId.toString() !== orderId) {
        throw new Error(
          "Refund payment does not belong to the specified order."
        );
      }

      if (payment.status === "refunded") {
        return;
      }

      if (payment.status !== "refund_pending") {
        return;
      }

      const expectedAmountMinor = Math.round(payment.amount * 100);

      // Never restore inventory for a partial refund.
      if (refundedAmountMinor < expectedAmountMinor) {
        await Payment.updateOne(
          { _id: paymentId, status: "refund_pending" },
          {
            $set: {
              refundId,
              failureReason:
                "Stripe has not confirmed a full refund. Inventory was not restored.",
            },
          },
          { session }
        );

        return;
      }

      const orderObjectId = new mongoose.Types.ObjectId(orderId);
      const now = new Date();

      /*
       * Restore stock only if this order previously deducted it.
       * Removing the marker and restoring the quantity happen atomically.
       */
      const restoredBatch = await Batch.findOneAndUpdate(
        {
          _id: order.batchId,
          stockDeductedOrderIds: orderObjectId,
        },
        {
          $inc: {
            availableKg: order.quantityKg,
            soldKg: -order.quantityKg,
          },
          $pull: {
            stockDeductedOrderIds: orderObjectId,
          },
        },
        {
          new: true,
          session,
        }
      );

      /*
       * Reopen a sold-out batch only if its harvest date is still in
       * the future. Other batch statuses are never changed here.
       */
      if (
        restoredBatch &&
        restoredBatch.status === "sold_out" &&
        restoredBatch.harvestDate > now
      ) {
        await Batch.updateOne(
          {
            _id: restoredBatch._id,
            status: "sold_out",
            harvestDate: { $gt: now },
          },
          {
            $set: { status: "open" },
          },
          { session }
        );
      }

      await Payment.updateOne(
        {
          _id: paymentId,
          status: "refund_pending",
        },
        {
          $set: {
            status: "refunded",
            refundId,
            refundedAmount: payment.amount,
            refundedAt: now,
            failureReason: undefined,
          },
        },
        { session }
      );

      await Order.updateOne(
        {
          _id: orderId,
          paymentStatus: "refund_pending",
        },
        {
          $set: {
            paymentStatus: "refunded",
            refundedAt: now,
          },
        },
        { session }
      );
    });
  } finally {
    await session.endSession();
  }
};

/**
 * Creates or resumes a refund for the specified reason.
 *
 * Existing refund IDs are retrieved instead of creating another refund.
 */
const createOrResumeRefund = async (
  paymentId: string,
  orderId: string,
  expectedReason: RefundReason
): Promise<void> => {
  const payment = await Payment.findById(paymentId);

  if (
    !payment ||
    payment.status !== "refund_pending" ||
    getRefundReason(payment.refundReason) !== expectedReason
  ) {
    return;
  }

  const stripe = getStripe();

  if (payment.refundId) {
    const existingRefund = await stripe.refunds.retrieve(payment.refundId);

    if (existingRefund.status === "succeeded") {
      await finalizeFullRefund(
        paymentId,
        orderId,
        existingRefund.id,
        existingRefund.amount
      );
    } else {
      await Payment.updateOne(
        { _id: paymentId, status: "refund_pending" },
        {
          $set: {
            failureReason: `Stripe refund status: ${existingRefund.status ?? "unknown"}`,
          },
        }
      );
    }

    return;
  }

  if (!payment.stripePaymentIntentId) {
    throw new Error(
      "Cannot refund yet: Stripe PaymentIntent ID is missing."
    );
  }

  const refund = await stripe.refunds.create(
    {
      payment_intent: payment.stripePaymentIntentId,
      reason: "requested_by_customer",
      metadata: {
        orderId,
        paymentId,
        reason: expectedReason,
      },
    },
    {
      idempotencyKey:
        expectedReason === "buyer_cancellation"
          ? `krishihaat-buyer-cancel-refund-${orderId}`
          : `krishihaat-stock-refund-${orderId}`,
    }
  );

  await Payment.updateOne(
    {
      _id: paymentId,
      status: "refund_pending",
      refundReason: expectedReason,
    },
    {
      $set: {
        refundId: refund.id,
        failureReason:
          refund.status === "succeeded"
            ? undefined
            : `Stripe refund status: ${refund.status ?? "unknown"}`,
      },
    }
  );

  if (refund.status === "succeeded") {
    await finalizeFullRefund(
      paymentId,
      orderId,
      refund.id,
      refund.amount
    );
  }
};

const refundUnavailableStockPayment = async (
  paymentId: string,
  orderId: string
): Promise<void> => {
  await createOrResumeRefund(
    paymentId,
    orderId,
    "stock_unavailable"
  );
};

const refundBuyerCancellationPayment = async (
  paymentId: string,
  orderId: string
): Promise<void> => {
  await createOrResumeRefund(
    paymentId,
    orderId,
    "buyer_cancellation"
  );
};

/**
 * Reconciles an existing buyer-cancellation refund when the buyer
 * retries the cancellation endpoint.
 *
 * This function does not create another refund. It retrieves the
 * existing Stripe refund and finalizes it when Stripe confirms success.
 */
const reconcileBuyerCancellationRefund = async (
  paymentId: string,
  orderId: string
): Promise<{
  refundId?: string;
  refundStatus: string;
  message: string;
}> => {
  const payment = await Payment.findOne({
    _id: paymentId,
    orderId,
    status: "refund_pending",
    refundReason: "buyer_cancellation",
  });

  if (!payment) {
    throw new Error(
      "The buyer-cancellation payment could not be found in a valid refund state."
    );
  }

  if (!payment.refundId) {
    return {
      refundStatus: "not_created",
      message: "No Stripe refund has been created yet.",
    };
  }

  const stripe = getStripe();
  const refund = await stripe.refunds.retrieve(payment.refundId);

  if (
    refund.payment_intent &&
    getPaymentIntentId(refund.payment_intent) !==
      payment.stripePaymentIntentId
  ) {
    throw new Error(
      "The Stripe refund does not match the payment intent."
    );
  }

  if (refund.status === "succeeded") {
    await finalizeFullRefund(
      paymentId,
      orderId,
      refund.id,
      refund.amount
    );

    return {
      refundId: refund.id,
      refundStatus: refund.status,
      message:
        "Stripe confirmed the refund. Payment and inventory reconciliation completed.",
    };
  }

  if (refund.status === "failed" || refund.status === "canceled") {
    await Payment.updateOne(
      {
        _id: paymentId,
        orderId,
        status: "refund_pending",
        refundId: refund.id,
      },
      {
        $set: {
          failureReason:
            refund.failure_reason ??
            `Stripe refund reached terminal status: ${refund.status}.`,
        },
      }
    );

    return {
      refundId: refund.id,
      refundStatus: refund.status,
      message:
        "The previous refund attempt did not complete. No duplicate refund was created.",
    };
  }

  return {
    refundId: refund.id,
    refundStatus: refund.status ?? "unknown",
    message: "The Stripe refund is still being processed.",
  };
};

/**
 * Processes a successful Checkout Session.
 *
 * Stock deduction and order/payment confirmation are transactional.
 * This prevents a concurrent buyer cancellation from being confirmed
 * or having stock deducted after cancellation.
 */
const processSuccessfulCheckout = async (
  checkoutSession: Stripe.Checkout.Session,
  eventId: string
): Promise<void> => {
  const orderId = checkoutSession.metadata?.orderId;
  const paymentId = checkoutSession.metadata?.paymentId;
  const buyerId = checkoutSession.metadata?.buyerId;

  const paymentIntentId = getPaymentIntentId(
    checkoutSession.payment_intent
  );

  if (!orderId || !paymentId || !buyerId) {
    throw new Error("Stripe Checkout metadata is incomplete.");
  }

  if (
    !mongoose.isValidObjectId(orderId) ||
    !mongoose.isValidObjectId(paymentId) ||
    !mongoose.isValidObjectId(buyerId)
  ) {
    throw new Error("Stripe Checkout metadata contains invalid IDs.");
  }

  if (!paymentIntentId) {
    throw new Error(
      "Stripe PaymentIntent ID is missing from the completed Checkout Session."
    );
  }

  const [initialOrder, initialPayment] = await Promise.all([
    Order.findById(orderId),
    Payment.findById(paymentId),
  ]);

  if (!initialOrder || !initialPayment) {
    throw new Error("The order or payment record was not found.");
  }

  if (
    initialOrder.buyerId.toString() !== buyerId ||
    initialPayment.buyerId.toString() !== buyerId ||
    initialPayment.orderId.toString() !== orderId
  ) {
    throw new Error(
      "Stripe metadata does not match the database records."
    );
  }

  if (
    (initialOrder.stripeCheckoutSessionId &&
      initialOrder.stripeCheckoutSessionId !== checkoutSession.id) ||
    (initialPayment.stripeCheckoutSessionId &&
      initialPayment.stripeCheckoutSessionId !== checkoutSession.id)
  ) {
    throw new Error("Stripe Checkout Session ID does not match.");
  }

  if (
    checkoutSession.amount_total !==
      Math.round(initialPayment.amount * 100) ||
    checkoutSession.currency?.toLowerCase() !==
      initialPayment.currency.toLowerCase()
  ) {
    throw new Error(
      "Stripe payment amount or currency does not match."
    );
  }

  if (
    initialPayment.status === "succeeded" ||
    initialPayment.status === "refunded"
  ) {
    return;
  }

  /*
   * A cancellation or stock-unavailable refund may already have started.
   * Never deduct stock again in either case.
   */
  if (initialPayment.status === "refund_pending") {
    const reason = getRefundReason(initialPayment.refundReason);

    if (reason === "buyer_cancellation") {
      await Payment.updateOne(
        { _id: paymentId, status: "refund_pending" },
        { $set: { stripePaymentIntentId: paymentIntentId } }
      );

      await refundBuyerCancellationPayment(paymentId, orderId);
      return;
    }

    if (reason === "stock_unavailable") {
      await Payment.updateOne(
        { _id: paymentId, status: "refund_pending" },
        { $set: { stripePaymentIntentId: paymentIntentId } }
      );

      await refundUnavailableStockPayment(paymentId, orderId);
      return;
    }

    throw new Error("Refund reason is missing or invalid.");
  }

  if (initialPayment.status !== "pending") {
    return;
  }

  const session = await mongoose.startSession();

const outcome: { value: CheckoutOutcome } = {
  value: "ignored",
};
  try {
    await session.withTransaction(async () => {
      outcome.value = "ignored";

      const [order, payment] = await Promise.all([
        Order.findById(orderId).session(session),
        Payment.findById(paymentId).session(session),
      ]);

      if (!order || !payment) {
        throw new Error("The order or payment record was not found.");
      }

      if (
        order.buyerId.toString() !== buyerId ||
        payment.buyerId.toString() !== buyerId ||
        payment.orderId.toString() !== orderId
      ) {
        throw new Error(
          "Stripe metadata does not match the database records."
        );
      }

      if (payment.status === "refunded" || payment.status === "succeeded") {
        return;
      }

      if (payment.status === "refund_pending") {
        const reason = getRefundReason(payment.refundReason);

        if (reason === "buyer_cancellation") {
          outcome.value = "buyer_cancellation";
        } else if (reason === "stock_unavailable") {
          outcome.value = "stock_unavailable";
        } else {
          throw new Error("Refund reason is missing or invalid.");
        }

        return;
      }

      if (payment.status !== "pending") {
        return;
      }

      // A cancelled order must never be confirmed by a late webhook.
      if (
        order.status !== "pending" ||
        order.paymentStatus !== "pending"
      ) {
        return;
      }

      const orderObjectId = new mongoose.Types.ObjectId(orderId);

      const updatedBatch = await Batch.findOneAndUpdate(
        {
          _id: order.batchId,
          status: "open",
          availableKg: { $gte: order.quantityKg },
          stockDeductedOrderIds: { $ne: orderObjectId },
        },
        {
          $inc: {
            availableKg: -order.quantityKg,
            soldKg: order.quantityKg,
          },
          $addToSet: {
            stockDeductedOrderIds: orderObjectId,
          },
        },
        {
          new: true,
          session,
        }
      );

      let stockAlreadyDeducted = Boolean(updatedBatch);

      if (!stockAlreadyDeducted) {
        const existingMarker = await Batch.exists({
          _id: order.batchId,
          stockDeductedOrderIds: orderObjectId,
        }).session(session);

        stockAlreadyDeducted = Boolean(existingMarker);
      }

      if (!stockAlreadyDeducted) {
        const now = new Date();

        const orderResult = await Order.updateOne(
          {
            _id: orderId,
            status: "pending",
            paymentStatus: "pending",
          },
          {
            $set: {
              status: "cancelled",
              paymentStatus: "refund_pending",
              cancelledAt: now,
              cancellationReason:
                "The requested harvest quantity was no longer available after payment.",
              stripeCheckoutSessionId: checkoutSession.id,
              stripePaymentIntentId: paymentIntentId,
            },
          },
          { session }
        );

        if (orderResult.modifiedCount !== 1) {
          throw new Error(
            "The order changed while processing the successful payment."
          );
        }

        const paymentResult = await Payment.updateOne(
          {
            _id: paymentId,
            status: "pending",
          },
          {
            $set: {
              status: "refund_pending",
              refundReason: "stock_unavailable",
              failureReason:
                "Stock unavailable after successful Stripe payment.",
              stripeCheckoutSessionId: checkoutSession.id,
              stripePaymentIntentId: paymentIntentId,
              stripeEventId: eventId,
            },
          },
          { session }
        );

        if (paymentResult.modifiedCount !== 1) {
          throw new Error(
            "The payment changed while processing the successful payment."
          );
        }

        outcome.value = "stock_unavailable";
        return;
      }

      const now = new Date();

      if (updatedBatch && updatedBatch.availableKg === 0) {
        await Batch.updateOne(
          {
            _id: order.batchId,
            availableKg: 0,
            status: "open",
          },
          {
            $set: { status: "sold_out" },
          },
          { session }
        );
      }

      const orderResult = await Order.updateOne(
        {
          _id: orderId,
          status: "pending",
          paymentStatus: "pending",
        },
        {
          $set: {
            status: "confirmed",
            paymentStatus: "paid",
            paidAt: now,
            stripeCheckoutSessionId: checkoutSession.id,
            stripePaymentIntentId: paymentIntentId,
          },
        },
        { session }
      );

      if (orderResult.modifiedCount !== 1) {
        throw new Error("The order changed while confirming payment.");
      }

      const paymentResult = await Payment.updateOne(
        {
          _id: paymentId,
          status: "pending",
        },
        {
          $set: {
            status: "succeeded",
            paidAt: now,
            stripeCheckoutSessionId: checkoutSession.id,
            stripePaymentIntentId: paymentIntentId,
            stripeEventId: eventId,
          },
        },
        { session }
      );

      if (paymentResult.modifiedCount !== 1) {
        throw new Error("The payment changed while confirming payment.");
      }

      outcome.value = "completed";
    });
  } finally {
    await session.endSession();
  }

  if (outcome.value === "buyer_cancellation") {
    await Payment.updateOne(
      { _id: paymentId, status: "refund_pending" },
      { $set: { stripePaymentIntentId: paymentIntentId } }
    );

    await refundBuyerCancellationPayment(paymentId, orderId);
    return;
  }

  if (outcome.value === "stock_unavailable") {
    await refundUnavailableStockPayment(paymentId, orderId);
    return;
  }

  if (outcome.value === "completed") {
    console.log(
      `Stripe payment processed: order=${orderId}, quantity=${initialOrder.quantityKg}kg`
    );
  }
};

/**
 * Handles an expired Checkout Session.
 * A cancellation or completed payment is never overwritten.
 */
const processExpiredCheckout = async (
  checkoutSession: Stripe.Checkout.Session,
  eventId: string
): Promise<void> => {
  const orderId = checkoutSession.metadata?.orderId;
  const paymentId = checkoutSession.metadata?.paymentId;

  if (!orderId || !paymentId) {
    throw new Error(
      "Expired Checkout Session metadata is incomplete."
    );
  }

  if (
    !mongoose.isValidObjectId(orderId) ||
    !mongoose.isValidObjectId(paymentId)
  ) {
    throw new Error(
      "Expired Checkout Session contains invalid IDs."
    );
  }

  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const [payment, order] = await Promise.all([
        Payment.findById(paymentId).session(session),
        Order.findById(orderId).session(session),
      ]);

      if (!payment || !order) {
        throw new Error("The order or payment record was not found.");
      }

      if (payment.orderId.toString() !== orderId) {
        throw new Error(
          "Expired Checkout Session does not match the payment order."
        );
      }

      if (
        (payment.stripeCheckoutSessionId &&
          payment.stripeCheckoutSessionId !== checkoutSession.id) ||
        (order.stripeCheckoutSessionId &&
          order.stripeCheckoutSessionId !== checkoutSession.id)
      ) {
        throw new Error("Expired Checkout Session ID does not match.");
      }

      // A completed payment, cancellation, or other state transition
      // must never be overwritten by a late expiration event.
      if (
        payment.status !== "pending" ||
        order.paymentStatus !== "pending" ||
        order.status !== "pending"
      ) {
        return;
      }

      const orderObjectId = new mongoose.Types.ObjectId(orderId);
      const stockAlreadyDeducted = await Batch.exists({
        _id: order.batchId,
        stockDeductedOrderIds: orderObjectId,
      }).session(session);

      if (stockAlreadyDeducted) {
        return;
      }

      const now = new Date();

      const orderResult = await Order.updateOne(
        {
          _id: orderId,
          status: "pending",
          paymentStatus: "pending",
        },
        {
          $set: {
            status: "cancelled",
            paymentStatus: "failed",
            cancelledAt: now,
            cancellationReason: "Payment session expired.",
          },
        },
        { session }
      );

      if (orderResult.modifiedCount !== 1) {
        return;
      }

      const paymentResult = await Payment.updateOne(
        {
          _id: paymentId,
          status: "pending",
        },
        {
          $set: {
            status: "failed",
            failureReason: "Stripe Checkout Session expired.",
            stripeEventId: eventId,
          },
        },
        { session }
      );

      if (paymentResult.modifiedCount !== 1) {
        throw new Error(
          "The payment changed while processing the expired Checkout Session."
        );
      }
    });
  } finally {
    await session.endSession();
  }
};
/**
 * Reconciles a refund using the related Stripe Charge.
 * A full refund is confirmed only when the charge's total refunded
 * amount covers the complete original charge amount.
 */
const processRefundedCharge = async (
  charge: Stripe.Charge,
  refundId?: string
): Promise<void> => {
  const paymentIntentId = getPaymentIntentId(charge.payment_intent);

  if (!paymentIntentId) {
    return;
  }

  const payment = await Payment.findOne({
    stripePaymentIntentId: paymentIntentId,
  });

  if (!payment) {
    return;
  }

  if (payment.status === "refunded") {
    return;
  }

  if (payment.status !== "refund_pending") {
    return;
  }

  if (
    charge.currency.toLowerCase() !== payment.currency.toLowerCase()
  ) {
    throw new Error(
      "Refund currency does not match the stored payment."
    );
  }

  const expectedAmountMinor = Math.round(payment.amount * 100);

  if (charge.amount_refunded < expectedAmountMinor) {
    return;
  }

  const orderId = payment.orderId.toString();

  const matchingRefund =
    charge.refunds?.data.find(
      (refund) =>
        refund.metadata?.paymentId === payment._id.toString()
    ) ??
    charge.refunds?.data.find(
      (refund) => refund.status === "succeeded"
    );

  const confirmedRefundId =
    refundId ?? matchingRefund?.id ?? payment.refundId;

  if (!confirmedRefundId) {
    throw new Error(
      "A confirmed Stripe refund ID could not be identified."
    );
  }

  await finalizeFullRefund(
    payment._id.toString(),
    orderId,
    confirmedRefundId,
    charge.amount_refunded
  );
};

/**
 * Handles Stripe refund.updated events.
 */
const processRefundUpdated = async (
  refund: Stripe.Refund
): Promise<void> => {
  const paymentId = refund.metadata?.paymentId;
  const orderId = refund.metadata?.orderId;

  if (refund.status === "succeeded") {
    // Preserve the existing successful-refund flow. The Charge remains the
    // source of truth for confirming that the complete payment was refunded.
    if (
      paymentId &&
      orderId &&
      mongoose.isValidObjectId(paymentId) &&
      mongoose.isValidObjectId(orderId)
    ) {
      const payment = await Payment.findById(paymentId);

      if (!payment || payment.orderId.toString() !== orderId) {
        return;
      }

      if (payment.refundId && payment.refundId !== refund.id) {
        return;
      }

      const refundPaymentIntentId = getPaymentIntentId(refund.payment_intent);

      if (
        refundPaymentIntentId &&
        payment.stripePaymentIntentId &&
        refundPaymentIntentId !== payment.stripePaymentIntentId
      ) {
        return;
      }
    }

    const chargeId =
      typeof refund.charge === "string"
        ? refund.charge
        : refund.charge?.id;

    if (!chargeId) {
      return;
    }

    const stripe = getStripe();
    const charge = await stripe.charges.retrieve(chargeId);

    await processRefundedCharge(charge, refund.id);
    return;
  }

  if (refund.status !== "failed" && refund.status !== "canceled") {
    // Pending and other non-terminal states need no database transition.
    return;
  }

  let payment: Awaited<ReturnType<typeof Payment.findOne>> = null;

  if (
    paymentId &&
    orderId &&
    mongoose.isValidObjectId(paymentId) &&
    mongoose.isValidObjectId(orderId)
  ) {
    payment = await Payment.findOne({
      _id: paymentId,
      orderId,
    });
  } else {
    // Some Stripe events may not contain metadata. Use the exact stored
    // refund ID rather than performing a broad lookup.
    payment = await Payment.findOne({ refundId: refund.id });
  }

  if (!payment) {
    return;
  }

  if (orderId && payment.orderId.toString() !== orderId) {
    return;
  }

  if (payment.refundId && payment.refundId !== refund.id) {
    return;
  }

  const refundPaymentIntentId = getPaymentIntentId(refund.payment_intent);

  if (
    refundPaymentIntentId &&
    payment.stripePaymentIntentId &&
    refundPaymentIntentId !== payment.stripePaymentIntentId
  ) {
    return;
  }

  if (
    payment.status !== "refund_pending" ||
    !getRefundReason(payment.refundReason)
  ) {
    return;
  }

  // Record terminal failures without creating another refund or restoring
  // inventory. Keep the payment refund_pending for manual/retry handling.
  await Payment.updateOne(
    {
      _id: payment._id,
      orderId: payment.orderId,
      status: "refund_pending",
      $or: [
        { refundId: refund.id },
        { refundId: { $exists: false } },
        { refundId: null },
      ],
    },
    {
      $set: {
        refundId: refund.id,
        failureReason:
          refund.failure_reason ??
          `Stripe refund reached terminal status: ${refund.status}.`,
      },
    }
  );
};

const handleStripeEvent = async (
  event: Stripe.Event
): Promise<void> => {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const checkoutSession = event.data.object as Stripe.Checkout.Session;

      if (checkoutSession.payment_status !== "paid") {
        return;
      }

      await processSuccessfulCheckout(checkoutSession, event.id);
      return;
    }

    case "checkout.session.expired": {
      const checkoutSession = event.data.object as Stripe.Checkout.Session;

      await processExpiredCheckout(checkoutSession, event.id);
      return;
    }

    case "refund.updated": {
      const refund = event.data.object as Stripe.Refund;

      await processRefundUpdated(refund);
      return;
    }

    case "charge.refunded": {
      const charge = event.data.object as Stripe.Charge;

      await processRefundedCharge(charge);
      return;
    }

    default:
      return;
  }
};

export const stripeWebhookService = {
  handleStripeEvent,
  reconcileBuyerCancellationRefund,
};
