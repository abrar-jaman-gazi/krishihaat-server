import Payment from "./payment.model.js";
import AppError from "../../utils/AppError.js";

interface PaymentQuery {
  page?: number;
  limit?: number;
}

const getPagination = (query: PaymentQuery) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(query.limit) || 9));

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
};

// Get payment history belonging to one buyer.
const getBuyerPayments = async (
  buyerId: string,
  query: PaymentQuery
) => {
  const { page, limit, skip } = getPagination(query);

  const filter = { buyerId };

  const [payments, total] = await Promise.all([
    Payment.find(filter)
      .populate({
        path: "orderId",
        select: "quantityKg totalAmount status paymentStatus batchId createdAt",
        populate: {
          path: "batchId",
          select: "title harvestDate district location",
        },
      })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    Payment.countDocuments(filter),
  ]);

  return {
    payments,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// Get all payments for administrators.
const getAllPayments = async (query: PaymentQuery) => {
  const { page, limit, skip } = getPagination(query);

  const [payments, total] = await Promise.all([
    Payment.find()
      .populate({
        path: "buyerId",
        select: "name email phone",
      })
      .populate({
        path: "orderId",
        select: "quantityKg totalAmount status paymentStatus batchId createdAt",
        populate: {
          path: "batchId",
          select: "title harvestDate district location",
        },
      })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    Payment.countDocuments(),
  ]);

  return {
    payments,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// Get one payment belonging to a buyer.
const getBuyerPaymentById = async (
  paymentId: string,
  buyerId: string
) => {
  if (!/^[0-9a-fA-F]{24}$/.test(paymentId)) {
    throw new AppError("Invalid payment ID.", 400);
  }

  const payment = await Payment.findOne({
    _id: paymentId,
    buyerId,
  })
    .populate("orderId")
    .lean();

  if (!payment) {
    throw new AppError("Payment not found.", 404);
  }

  return payment;
};

export const paymentService = {
  getBuyerPayments,
  getAllPayments,
  getBuyerPaymentById,
};
