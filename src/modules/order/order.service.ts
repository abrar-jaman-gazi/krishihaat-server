
import mongoose from "mongoose";

import Order from "./order.model.js";
import Payment from "../payment/payment.model.js";
import Batch from "../batch/batch.model.js";
import AppError from "../../utils/AppError.js";
import { getStripe } from "../../config/stripe.js";
import { stripeWebhookService } from "../payment/stripe-webhook.service.js";

interface CreateOrderInput {
  batchId: string;
  quantityKg: number;
  deliveryAddress: string;
  district: string;
  contactPhone: string;
}

interface ListQuery {
  page: number;
  limit: number;
  status?: string;
}

const validateId = (id: string): void => {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError("Invalid ID.", 400);
  }
};

const createOrder = async (
  buyerId: string,
  payload: CreateOrderInput
) => {
  validateId(payload.batchId);

  const batch = await Batch.findOne({
    _id: payload.batchId,
    status: "open",
  });

  if (!batch) {
    throw new AppError("This harvest batch is not available.", 404);
  }

  if (new Date(batch.harvestDate).getTime() <= Date.now()) {
    throw new AppError("This batch is no longer available for pre-order.", 400);
  }

  if (payload.quantityKg < batch.minOrderKg) {
    throw new AppError(
      `Minimum order quantity is ${batch.minOrderKg} kg.`,
      400
    );
  }

  if (payload.quantityKg > batch.availableKg) {
    throw new AppError(
      `Only ${batch.availableKg} kg is currently available.`,
      400
    );
  }

  const totalAmount = Number(
    (batch.pricePerKg * payload.quantityKg).toFixed(2)
  );

  const order = await Order.create({
    buyerId,
    batchId: batch._id,
    quantityKg: payload.quantityKg,
    pricePerKg: batch.pricePerKg,
    totalAmount,
    status: "pending",
    paymentStatus: "pending",
    deliveryAddress: payload.deliveryAddress,
    district: payload.district,
    contactPhone: payload.contactPhone,
  });

  const payment = await Payment.create({
    orderId: order._id,
    buyerId,
    amount: totalAmount,
    currency: "bdt",
    method: "stripe",
    status: "pending",
  });

  try {
    const stripe = getStripe();

    const successUrl = process.env.PAYMENT_SUCCESS_URL;
    const cancelUrl = process.env.PAYMENT_CANCEL_URL;

    if (!successUrl || !cancelUrl) {
      throw new Error("Payment redirect URLs are not configured.");
    }

    const checkoutSession = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          price_data: {
            currency: "bdt",
            product_data: {
              name: batch.title,
              description: `${payload.quantityKg} kg harvest pre-order`,
            },
            unit_amount: Math.round(totalAmount * 100),
          },
          quantity: 1,
        },
      ],
      metadata: {
        orderId: order._id.toString(),
        paymentId: payment._id.toString(),
        buyerId,
      },
      client_reference_id: order._id.toString(),
      success_url: successUrl,
      cancel_url: cancelUrl,
    });

    await Promise.all([
      Order.findByIdAndUpdate(order._id, {
        stripeCheckoutSessionId: checkoutSession.id,
      }),
      Payment.findByIdAndUpdate(payment._id, {
        stripeCheckoutSessionId: checkoutSession.id,
      }),
    ]);

    return {
      orderId: order._id,
      paymentId: payment._id,
      checkoutUrl: checkoutSession.url,
      sessionId: checkoutSession.id,
      amount: totalAmount,
      currency: "BDT",
    };
  } catch (error) {
    await Promise.all([
      Order.findByIdAndDelete(order._id),
      Payment.findByIdAndDelete(payment._id),
    ]);

    throw error;
  }
};

const getBuyerOrders = async (
  buyerId: string,
  query: ListQuery
) => {
  const filter: Record<string, unknown> = { buyerId };

  if (query.status) {
    filter.status = query.status;
  }

  const skip = (query.page - 1) * query.limit;

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .populate({
        path: "batchId",
        select: "title image harvestDate district location pricePerKg",
        populate: {
          path: "cropId",
          select: "name image",
        },
      })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit),

    Order.countDocuments(filter),
  ]);

  return {
    orders,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
};

const getOperatorOrders = async (
  operatorId: string,
  query: ListQuery
) => {
  const batches = await Batch.find({ operatorId }).select("_id");
  const batchIds = batches.map((batch) => batch._id);

  const filter: Record<string, unknown> = {
    batchId: { $in: batchIds },
  };

  if (query.status) {
    filter.status = query.status;
  }

  const skip = (query.page - 1) * query.limit;

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .populate("buyerId", "name email phone district")
      .populate("batchId", "title image harvestDate district")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit),

    Order.countDocuments(filter),
  ]);

  return {
    orders,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
};

// An operator can complete only a paid, confirmed order
// belonging to one of their own batches.
const completeOperatorOrder = async (
  orderId: string,
  operatorId: string
) => {
  validateId(orderId);

  const order = await Order.findById(orderId).select(
    "_id batchId status paymentStatus"
  );

  if (!order) {
    throw new AppError("Order not found.", 404);
  }

  const ownedBatch = await Batch.exists({
    _id: order.batchId,
    operatorId,
  });

  if (!ownedBatch) {
    throw new AppError("Order not found.", 404);
  }

  if (order.status === "completed") {
    throw new AppError("This order is already completed.", 409);
  }

  if (order.status !== "confirmed" || order.paymentStatus !== "paid") {
    throw new AppError(
      "Only confirmed and successfully paid orders can be completed.",
      409
    );
  }

  const updatedOrder = await Order.findOneAndUpdate(
    {
      _id: orderId,
      batchId: order.batchId,
      status: "confirmed",
      paymentStatus: "paid",
    },
    {
      $set: {
        status: "completed",
      },
    },
    {
      new: true,
      runValidators: true,
    }
  )
    .populate("buyerId", "name email phone district")
    .populate("batchId", "title image harvestDate district");

  if (!updatedOrder) {
    throw new AppError(
      "The order could not be completed. Its status may have changed. Refresh and try again.",
      409
    );
  }

  return updatedOrder;
};

/**
 * Initiates or resumes a buyer-cancellation refund.
 *
 * Existing refunds are reconciled through the webhook service.
 * A second refund is never created automatically for an existing
 * failed, canceled, or pending refund.
 */
const initiateBuyerCancellationRefund = async (
  orderId: string,
  paymentId: string
) => {
  const payment = await Payment.findById(paymentId);

  if (
    !payment ||
    payment.orderId.toString() !== orderId ||
    payment.status !== "refund_pending" ||
    payment.refundReason !== "buyer_cancellation"
  ) {
    throw new AppError(
      "The cancellation refund is not in a valid state.",
      409
    );
  }

  // An existing refund must be retrieved and reconciled, not recreated.
  if (payment.refundId) {
    const reconciliation =
      await stripeWebhookService.reconcileBuyerCancellationRefund(
        paymentId,
        orderId
      );

    const updatedPayment = await Payment.findById(paymentId);

    if (!updatedPayment) {
      throw new AppError("Payment record not found.", 404);
    }

    return {
      orderId,
      refundId: reconciliation.refundId ?? updatedPayment.refundId,
      refundStatus: reconciliation.refundStatus,
      paymentStatus: updatedPayment.status,
      message: reconciliation.message,
    };
  }

  if (!payment.stripePaymentIntentId) {
    throw new AppError(
      "Stripe payment reference is missing. Please contact support.",
      409
    );
  }

  try {
    const stripe = getStripe();

    const refund = await stripe.refunds.create(
      {
        payment_intent: payment.stripePaymentIntentId,
        reason: "requested_by_customer",
        metadata: {
          orderId,
          paymentId: payment._id.toString(),
          reason: "buyer_cancellation",
        },
      },
      {
        idempotencyKey: `krishihaat-buyer-cancel-refund-${orderId}`,
      }
    );

    await Payment.updateOne(
      {
        _id: payment._id,
        status: "refund_pending",
        refundReason: "buyer_cancellation",
      },
      {
        $set: {
          refundId: refund.id,
          failureReason:
            refund.status === "succeeded"
              ? "Stripe refund succeeded; awaiting reconciliation."
              : `Stripe refund status: ${refund.status ?? "unknown"}`,
        },
      }
    );

    // Reconcile immediately if Stripe already reports success.
    // Otherwise, the webhook will complete reconciliation later.
   // Immediately reconcile every Stripe refund status.
// Succeeded refunds finalize payment and inventory.
// Failed/canceled refunds record their terminal failure.
// Pending refunds remain pending.
const reconciliation =
  await stripeWebhookService.reconcileBuyerCancellationRefund(
    paymentId,
    orderId
  );

    const updatedPayment = await Payment.findById(paymentId);

    return {
      orderId,
      refundId: refund.id,
      refundStatus: reconciliation.refundStatus,
paymentStatus: updatedPayment?.status ?? "refund_pending",
message: reconciliation.message,
    };
  } catch (error) {
    // Do not overwrite a successful reconciliation with an error.
    const latestPayment = await Payment.findById(paymentId);

    if (latestPayment?.status === "refunded") {
      return {
        orderId,
        refundId: latestPayment.refundId,
        refundStatus: "succeeded",
        paymentStatus: "refunded",
        message: "The cancellation refund was successfully completed.",
      };
    }

    await Payment.updateOne(
      {
        _id: payment._id,
        status: "refund_pending",
        refundReason: "buyer_cancellation",
      },
      {
        $set: {
          failureReason:
            error instanceof Error
              ? `Stripe refund request or reconciliation failed: ${error.message}`
              : "Stripe refund request or reconciliation failed.",
        },
      }
    );

    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      "Cancellation was recorded, but Stripe could not complete the refund request yet. The refund remains pending.",
      503
    );
  }
};

/**
 * Updates the order and payment together when a buyer cancels.
 * MongoDB transaction prevents one record being changed without the other.
 */
const recordBuyerCancellation = async (
  orderId: string,
  buyerId: string,
  paymentId: string,
  paymentIntentId: string
) => {
  const session = await mongoose.startSession();

  try {
    let result:
      | {
          orderId: string;
          paymentId: string;
          alreadyProcessing: boolean;
        }
      | undefined;

    await session.withTransaction(async () => {
      result = undefined;

      const [order, payment] = await Promise.all([
        Order.findOne({
          _id: orderId,
          buyerId,
        }).session(session),

        Payment.findOne({
          _id: paymentId,
          buyerId,
          orderId,
        }).session(session),
      ]);

      if (!order || !payment) {
        throw new AppError("Order or payment record not found.", 404);
      }

      if (order.status === "completed") {
        throw new AppError("Completed orders cannot be cancelled.", 409);
      }

      if (
        order.status === "cancelled" &&
        order.paymentStatus === "refund_pending" &&
        payment.status === "refund_pending" &&
        payment.refundReason === "buyer_cancellation"
      ) {
        result = {
          orderId: order._id.toString(),
          paymentId: payment._id.toString(),
          alreadyProcessing: true,
        };
        return;
      }

      if (
        !["pending", "confirmed"].includes(order.status) ||
        !["pending", "paid"].includes(order.paymentStatus)
      ) {
        throw new AppError(
          "This order cannot be cancelled in its current state.",
          409
        );
      }

      if (!["pending", "succeeded"].includes(payment.status)) {
        throw new AppError(
          "This payment cannot be refunded in its current state.",
          409
        );
      }

      const now = new Date();

      const orderResult = await Order.updateOne(
        {
          _id: orderId,
          buyerId,
          status: { $in: ["pending", "confirmed"] },
          paymentStatus: { $in: ["pending", "paid"] },
        },
        {
          $set: {
            status: "cancelled",
            paymentStatus: "refund_pending",
            cancelledAt: now,
            cancellationReason: "Cancellation requested by the buyer.",
            stripePaymentIntentId: paymentIntentId,
          },
        },
        { session }
      );

      if (orderResult.modifiedCount !== 1) {
        throw new AppError(
          "The order status changed while cancellation was processing. Please refresh and try again.",
          409
        );
      }

      const paymentResult = await Payment.updateOne(
        {
          _id: paymentId,
          buyerId,
          orderId,
          status: { $in: ["pending", "succeeded"] },
        },
        {
          $set: {
            status: "refund_pending",
            refundReason: "buyer_cancellation",
            stripePaymentIntentId: paymentIntentId,
            failureReason: "Buyer requested order cancellation.",
          },
        },
        { session }
      );

      if (paymentResult.modifiedCount !== 1) {
        throw new AppError(
          "The payment state changed while cancellation was processing.",
          409
        );
      }

      result = {
        orderId,
        paymentId,
        alreadyProcessing: false,
      };
    });

    if (!result) {
      throw new AppError(
        "Cancellation could not be recorded. Please try again.",
        409
      );
    }

    return result;
  } finally {
    await session.endSession();
  }
};

// Cancel a buyer's order and initiate a full Stripe refund when paid.
const cancelBuyerOrder = async (
  orderId: string,
  buyerId: string
) => {
  validateId(orderId);

  const order = await Order.findOne({
    _id: orderId,
    buyerId,
  });

  if (!order) {
    throw new AppError("Order not found.", 404);
  }

  if (order.status === "completed") {
    throw new AppError("Completed orders cannot be cancelled.", 409);
  }

  const payment = await Payment.findOne({
    orderId: order._id,
    buyerId,
  });

  if (!payment) {
    throw new AppError("Payment record not found.", 404);
  }

  // Allow a buyer to retry a previously recorded cancellation refund.
  if (
    order.status === "cancelled" &&
    order.paymentStatus === "refund_pending" &&
    payment.status === "refund_pending" &&
    payment.refundReason === "buyer_cancellation"
  ) {
    const refundResult = await initiateBuyerCancellationRefund(
      order._id.toString(),
      payment._id.toString()
    );

    const latestPayment = await Payment.findById(payment._id);

  return {
  ...refundResult,
  orderId: order._id,
  status: "cancelled",
  paymentStatus: latestPayment?.status ?? "refund_pending",
};
  }

  if (order.status === "cancelled") {
    throw new AppError("This order has already been cancelled.", 409);
  }

  const stripe = getStripe();

  let paymentIntentId = payment.stripePaymentIntentId;

  /*
   * For an unpaid pending order, first ask Stripe to expire the
   * Checkout Session. Retrieve it again to handle a concurrent payment.
   */
  if (
    payment.status === "pending" &&
    order.paymentStatus === "pending"
  ) {
    if (!payment.stripeCheckoutSessionId) {
      throw new AppError(
        "The checkout session is not available yet. Please try again later.",
        409
      );
    }

    let checkoutSession = await stripe.checkout.sessions.retrieve(
      payment.stripeCheckoutSessionId
    );

    if (checkoutSession.status === "open") {
      try {
        await stripe.checkout.sessions.expire(checkoutSession.id);
      } catch {
        // The session may have completed between retrieval and expiration.
      }

      checkoutSession = await stripe.checkout.sessions.retrieve(
        checkoutSession.id
      );
    }

    if (
      checkoutSession.payment_status === "paid" ||
      checkoutSession.status === "complete"
    ) {
      if (checkoutSession.payment_status !== "paid") {
        throw new AppError(
          "Payment processing is still in progress. Please try again after Stripe confirms the payment result.",
          409
        );
      }

      paymentIntentId =
        typeof checkoutSession.payment_intent === "string"
          ? checkoutSession.payment_intent
          : checkoutSession.payment_intent?.id;

      if (!paymentIntentId) {
        throw new AppError(
          "The successful payment is awaiting Stripe confirmation. Please try again later.",
          409
        );
      }
    } else if (
      checkoutSession.status === "expired" &&
      checkoutSession.payment_status === "unpaid"
    ) {
      const session = await mongoose.startSession();

      try {
        await session.withTransaction(async () => {
          const [currentOrder, currentPayment] = await Promise.all([
            Order.findOne({
              _id: orderId,
              buyerId,
              status: "pending",
              paymentStatus: "pending",
            }).session(session),

            Payment.findOne({
              _id: payment._id,
              status: "pending",
            }).session(session),
          ]);

          if (!currentOrder || !currentPayment) {
            throw new AppError(
              "The order or payment status changed while cancellation was processing. Please refresh and try again.",
              409
            );
          }

          const now = new Date();

          const orderResult = await Order.updateOne(
            {
              _id: orderId,
              buyerId,
              status: "pending",
              paymentStatus: "pending",
            },
            {
              $set: {
                status: "cancelled",
                paymentStatus: "failed",
                cancelledAt: now,
                cancellationReason:
                  "Cancelled by the buyer before payment.",
              },
            },
            { session }
          );

          const paymentResult = await Payment.updateOne(
            {
              _id: payment._id,
              status: "pending",
            },
            {
              $set: {
                status: "failed",
                failureReason:
                  "Checkout session expired after buyer cancellation.",
              },
            },
            { session }
          );

          if (
            orderResult.modifiedCount !== 1 ||
            paymentResult.modifiedCount !== 1
          ) {
            throw new AppError(
              "The order or payment status changed while cancellation was processing.",
              409
            );
          }
        });
      } finally {
        await session.endSession();
      }

      return {
        orderId: order._id,
        status: "cancelled",
        paymentStatus: "failed",
        message: "Unpaid order cancelled successfully.",
      };
    } else {
      throw new AppError(
        "Stripe has not confirmed that this checkout session is unpaid and expired. Please try again later.",
        409
      );
    }
  }

  if (!paymentIntentId) {
    throw new AppError(
      "Stripe payment reference is missing. Please contact support.",
      409
    );
  }

  // Record cancellation and refund_pending together.
  await recordBuyerCancellation(
    order._id.toString(),
    buyerId,
    payment._id.toString(),
    paymentIntentId
  );

  // Stripe API calls happen outside the database transaction.
  const refundResult = await initiateBuyerCancellationRefund(
    order._id.toString(),
    payment._id.toString()
  );

  const latestPayment = await Payment.findById(payment._id);

 return {
  ...refundResult,
  orderId: order._id,
  status: "cancelled",
  paymentStatus: latestPayment?.status ?? "refund_pending",
};
};

const getAllOrders = async (query: ListQuery) => {
  const filter: Record<string, unknown> = {};

  if (query.status) {
    filter.status = query.status;
  }

  const skip = (query.page - 1) * query.limit;

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .populate("buyerId", "name email phone")
      .populate("batchId", "title image harvestDate district")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit),

    Order.countDocuments(filter),
  ]);

  return {
    orders,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
};

const getBuyerOrderById = async (
  orderId: string,
  buyerId: string
) => {
  validateId(orderId);

  const order = await Order.findOne({
    _id: orderId,
    buyerId,
  })
    .populate("batchId")
    .populate("buyerId", "name email phone");

  if (!order) {
    throw new AppError("Order not found.", 404);
  }

  return order;
};

export const orderService = {
  createOrder,
  getBuyerOrders,
  getOperatorOrders,
  completeOperatorOrder,
  getAllOrders,
  getBuyerOrderById,
  cancelBuyerOrder,
};
