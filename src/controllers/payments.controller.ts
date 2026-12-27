import type { Request, Response } from "express";
import { createPayment, IdempotencyConflictError, getPaymentById } from "../services/payments.service.js";

export async function handleCreatePayment(req: Request, res: Response) {
  const idempotencyKey = req.headers["idempotency-key"] as string;
  const { amount, currency } = req.body;

  if (!idempotencyKey) {
    return res.status(400).json({ error: "Idempotency-Key header is required" });
  }

  if (typeof amount !== "number" || amount < 0) {
    return res.status(400).json({ error: "amount must be a number >= 0" });
  }

  if (typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)) {
    return res.status(400).json({ error: "currency must be a 3-letter uppercase code (e.g. INR, USD)" });
  }

  //const payment = await createPayment(idempotencyKey, amount, currency);

  //res.status(201).json(payment);
  try {
  const payment = await createPayment(idempotencyKey, amount, currency);
  res.status(201).json(payment);
  } catch (error) {
  if (error instanceof IdempotencyConflictError) {
    return res.status(422).json({ error: error.message });
  }
  throw error;
}
}

export async function handleGetPayment(req: Request, res: Response) {
  const payment = await getPaymentById(req.params.id as string);

  if (!payment) {
    return res.status(404).json({ error: "Payment not found" });
  }

  res.json(payment);
}