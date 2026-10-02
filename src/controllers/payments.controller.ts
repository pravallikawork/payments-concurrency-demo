import type { Request, Response } from "express";
import { createPayment } from "../services/payments.service.js";

export async function handleCreatePayment(req: Request, res: Response) {
  const idempotencyKey = req.headers["idempotency-key"] as string;
  const { amount, currency } = req.body;

  if (!idempotencyKey) {
    return res.status(400).json({ error: "Idempotency-Key header is required" });
  }

  const payment = await createPayment(idempotencyKey, amount, currency);

  res.status(201).json(payment);
}