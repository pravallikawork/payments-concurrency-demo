import { prisma } from "../lib/prisma.js";
import { Prisma } from "../generated/prisma/index.js";

export class IdempotencyConflictError extends Error {
  constructor() {
    super("Idempotency-Key was already used with a different request payload");
    this.name = "IdempotencyConflictError";
  }
}

export async function createPayment(idempotencyKey: string, amount: number, currency: string) {
  try {
    // Step 1: attempt to insert directly
    const payment = await prisma.payment.create({
      data: {
        idempotencyKey,
        amount,
        currency,
      },
    });

    // Step 2: this is genuinely new — "process" the payment (mocked for now)
    const updatedPayment = await prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: "SUCCEEDED",
        chargeId: `mock_charge_${payment.id}`,
      },
    });

    return updatedPayment;

  } catch (error) {
    // Step 3: was this a unique constraint violation?
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      // yes — this idempotency key already exists, return the existing row
      const existingPayment = await prisma.payment.findUnique({
        where: { idempotencyKey },
      });

      if (
        existingPayment &&
        (existingPayment.amount !== amount || existingPayment.currency !== currency)
      ) {
        throw new IdempotencyConflictError();
      }

      return existingPayment;
    }

    // Step 4: some other, unexpected error — let it propagate
    throw error;
  }
}

export async function getPaymentById(id: string) {
  return prisma.payment.findUnique({ where: { id } });
}