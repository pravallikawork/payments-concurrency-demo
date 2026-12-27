if (!process.env.DATABASE_URL?.includes("payments_test")) {
  throw new Error("Refusing to run tests against a non-test database");
}

import { describe, it, expect, beforeEach } from "vitest";
import { createPayment, IdempotencyConflictError} from "./payments.service.js";
import { prisma } from "../lib/prisma.js";


describe("createPayment", () => {
  beforeEach(async () => {
    await prisma.payment.deleteMany();
  });

  it("creates a new payment when the idempotency key is new", async () => {
    const payment = await createPayment("unit-test-key-1", 500, "INR");

    expect(payment?.status).toBe("SUCCEEDED");
    expect(payment?.amount).toBe(500);
    expect(payment?.currency).toBe("INR");
  });

  it("returns the same payment when the idempotency key is reused", async () => {
    const first = await createPayment("unit-test-key-2", 1000, "USD");
    const second = await createPayment("unit-test-key-2", 1000, "USD");

    expect(second?.id).toBe(first?.id);

    });
    it("rejects a reused key with a different payload", async () => {
      await createPayment("unit-test-key-3", 500, "INR");

      await expect(
      createPayment("unit-test-key-3", 9000, "INR")
      ).rejects.toThrow(IdempotencyConflictError);
  });
});