import "dotenv/config";
import mongoose from "mongoose";

import Order from "../modules/order/order.model.js";
import Payment from "../modules/payment/payment.model.js";
import Batch from "../modules/batch/batch.model.js";

async function main() {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is missing from the server environment.");
  }

  await mongoose.connect(process.env.MONGODB_URI);

  const orders = await Order.find()
    .sort({ createdAt: -1 })
    .limit(5)
    .lean();

  console.log("\n===== RECENT ORDERS AND PAYMENTS =====");

  for (const order of orders) {
    const payment = await Payment.findOne({ orderId: order._id }).lean();
    const batch = await Batch.findById(order.batchId).lean();

    console.log({
      orderId: String(order._id),
      quantityKg: order.quantityKg,
      orderStatus: order.status,
      orderPaymentStatus: order.paymentStatus,
      paymentId: payment ? String(payment._id) : "NOT FOUND",
      paymentStatus: payment?.status ?? "NOT FOUND",
      amount: payment?.amount ?? null,
      batchId: String(order.batchId),
      batchAvailableKg: batch?.availableKg ?? null,
      batchSoldKg: batch?.soldKg ?? null,
      stockDeductionRecorded: batch
        ? batch.stockDeductedOrderIds?.some(
            (id: mongoose.Types.ObjectId) =>
              id.toString() === order._id.toString()
          ) ?? false
        : false,
    });
  }

  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error("Inspection failed:", error.message);
  await mongoose.disconnect();
  process.exitCode = 1;
});
