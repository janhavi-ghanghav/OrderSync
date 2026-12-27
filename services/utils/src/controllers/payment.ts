// import dotenv from "dotenv";
// dotenv.config();

import { Request, Response } from "express";
import axios from "axios";
import Stripe from "stripe";
import { getRazorpay } from "../config/razorpay.js";
import { verifyRazorpaySignature } from "../config/verifyRazorpay.js";
import { publishPaymentSuccess } from "../config/payment.producer.js";

const getStripe = () => new Stripe(process.env.STRIPE_SECRET_KEY!);

// Loads an unpaid order and makes sure it belongs to the logged-in user.
// Sends the error response itself and returns null if it doesn't.
const getOwnOrder = async (req: Request, res: Response) => {
  const { orderId } = req.body;
  const { data } = await axios.get(
    `${process.env.RESTAURANT_SERVICE}/api/order/payment/${encodeURIComponent(orderId)}`,
    { headers: { "x-internal-key": process.env.INTERNAL_SERVICE_KEY } }
  );
  if (data.userId !== (req as any).user._id) {
    res.status(403).json({ message: "Not your order" });
    return null;
  }
  return data as { userId: string; amount: number };
};

export const createRazorpayOrder = async (req: Request, res: Response) => {
  const { orderId } = req.body;
  const data = await getOwnOrder(req, res);
  if (!data) return;
  const razorpayOrder = await getRazorpay().orders.create({
    amount: data.amount * 100,
    currency: "INR",
    receipt: String(orderId),
    // Binds this Razorpay order to our order; checked again during verification
    notes: { orderId: String(orderId) },
  });
  res.json({ razorpayOrderId: razorpayOrder.id, key: process.env.RAZORPAY_KEY_ID });
};

export const verifyRazorpayPayment = async (req: Request, res: Response) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature, orderId } = req.body;
  const isValid = verifyRazorpaySignature(razorpay_order_id, razorpay_payment_id, razorpay_signature);
  if (!isValid) {
    return res.status(400).json({ message: "Payment Verification failed" });
  }
  // A valid signature only proves the payment is real, not which order it paid for
  const razorpayOrder = await getRazorpay().orders.fetch(razorpay_order_id);
  if (razorpayOrder.notes?.orderId !== orderId) {
    return res.status(400).json({ message: "Payment does not belong to this order" });
  }

  await publishPaymentSuccess({
    orderId,
    paymentId: razorpay_payment_id,
    provider: "razorpay",
  });
  res.json({ message: "Payment Verified Successfully." });
};

export const payWithStripe = async (req: Request, res: Response) => {
  try {
    const { orderId } = req.body;
    const data = await getOwnOrder(req, res);
    if (!data) return;
    const session = await getStripe().checkout.sessions.create({
      payment_method_types: ["card"],
      mode: "payment",
      // Must close well before the unpaid order is deleted (Stripe's minimum is 30 minutes)
      expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
      line_items: [
        {
          price_data: {
            currency: "inr",
            product_data: { name: "OrderSync Food Order" },
            unit_amount: data.amount * 100,
          },
          quantity: 1,
        },
      ],
      metadata: { orderId },
      success_url: `${process.env.FRONTEND_URL}/ordersuccess?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.FRONTEND_URL}/checkout`,
    });
    res.json({ url: session.url });
  } catch (error) {
    res.status(500).json({ message: "Stripe payment failed." });
  }
};
export const demoPayment = async (req: Request, res: Response) => {
  // Fake payments are off unless explicitly enabled for a portfolio deployment
  if (process.env.DEMO_PAYMENTS !== "true") {
    return res.status(404).json({ message: "Demo payments are disabled" });
  }
  const { orderId } = req.body;
  if (!(await getOwnOrder(req, res))) return;
  await publishPaymentSuccess({ orderId, paymentId: `demo_${Date.now()}`, provider: "demo" });
  res.json({ message: "Order placed" });
};

export const verifyStripe = async (req: Request, res: Response) => {
  const { sessionId } = req.body;
  try {
    const session = await getStripe().checkout.sessions.retrieve(sessionId);
    if (!session) {
      return res.status(404).json({ message: "Payment Verification Failed" });
    }
    if (session.payment_status !== "paid") {
      return res.status(402).json({ message: "Payment not completed" });
    }
    const orderId = session.metadata?.orderId;
    if (!orderId) {
      return res.status(400).json({ message: "OrderId not found in stripe session" });
    }
    await publishPaymentSuccess({ orderId, paymentId: sessionId, provider: "stripe" });
    res.json({ message: "payment verified successfully" });
  } catch (error) {
    res.status(500).json({ message: "Stripe payment failed." });
  }
};