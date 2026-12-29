# Idempotent Payment Gateway

A payment API that guarantees **exactly-once payment creation** under retried or concurrent requests, using idempotency keys and a Postgres unique constraint.

## The problem

If a client retries a payment request (network timeout, double-click, crash and retry), a naive API charges the customer twice. This project makes that impossible: the same idempotency key always maps to one payment, and a duplicate request never creates a second charge.

## How it works

1. The client generates a unique `Idempotency-Key` per payment attempt and sends it as a header.
2. The server inserts a payment row with that key immediately, with no "check first" step.
3. **Insert succeeds:** it's a new payment. Process it (mocked processor) and mark it `SUCCEEDED`.
4. **Insert fails with a unique violation (Prisma `P2002`):** the key was already used. Look up the existing payment.
   - If the amount and currency match, return the existing payment.
   - If they differ, reject with `422`, because the key is being reused for a different payment.
5. **Any other error:** propagate it. It's a real failure, not a duplicate.

Race-safety comes from the database, not application code: Postgres enforces the `UNIQUE` constraint on `idempotencyKey` atomically, so simultaneous requests cannot create two rows.

## Proof

`src/script/concurrency-test.ts` fires 20 simultaneous requests with the same idempotency key:

```
Sent 20 concurrent requests.
Unique payment IDs returned: 1
PASS - only one payment was created
```

## Tech stack

Node.js, TypeScript, Express 5, PostgreSQL 16, Prisma 6, Docker Compose, Vitest

## Getting started

```bash
git clone https://github.com/pravscode/payments-concurrency-demo.git
cd payments-concurrency-demo
npm install
docker compose up -d
```

Create a `.env` file:

```
DATABASE_URL="postgresql://postgres:postgres@localhost:5433/payments_db?schema=public"
```

Then:

```bash
npx prisma migrate dev
npm run dev
```

The server runs on `http://localhost:3000`. Postgres is exposed on host port `5433` (mapped to 5432 inside the container) to avoid clashing with a local Postgres install.

## API

### `POST /payments`

Headers: `Idempotency-Key: <unique string>` (required)

Body:
```json
{ "amount": 500, "currency": "INR" }
```

- `amount`: number, must be >= 0 (zero is allowed for free or fully discounted orders)
- `currency`: 3 uppercase letters (e.g. `INR`, `USD`)

| Status | Meaning |
|---|---|
| `201` | Payment created, or the existing payment returned for a repeated key |
| `400` | Missing key, invalid amount, or invalid currency |
| `422` | Idempotency key reused with a different amount or currency |

### `GET /payments/:id`

Returns the payment with that id.

| Status | Meaning |
|---|---|
| `200` | Payment found |
| `404` | No payment with that id |

### `GET /health`

Returns `{ "status": "ok" }`.

## Tests

Tests run against a **separate database** (`payments_test`) so they never touch development data.

One-time setup:

```powershell
docker exec -it idempotent-payment-gateway-postgres-1 psql -U postgres -c "CREATE DATABASE payments_test;"
$env:DATABASE_URL="postgresql://postgres:postgres@localhost:5433/payments_test?schema=public"
npx prisma migrate deploy
$env:DATABASE_URL=$null
```

Create `.env.test` (gitignored):

```
DATABASE_URL="postgresql://postgres:postgres@localhost:5433/payments_test?schema=public"
```

Run:

```bash
npm test                                  # unit tests (Vitest)
npx tsx src/script/concurrency-test.ts    # concurrency proof (server must be running)
```

The test file refuses to run if `DATABASE_URL` does not point at `payments_test`, so a misconfiguration fails loudly instead of deleting real data.

## Project structure

```
src/
  routes/       URL-to-controller mapping
  controllers/  HTTP handling and input validation
  services/     business logic and database access
  lib/          shared Prisma client
  script/       concurrency test script
prisma/         schema and migrations
```

## Design decisions

- **PostgreSQL over MongoDB:** payments need strong consistency and hard uniqueness guarantees.
- **Insert first, handle the conflict:** "check, then insert" has a race window between the check and the insert. An atomic insert backed by a unique constraint does not.
- **Only `P2002` is treated as a duplicate:** other database errors are re-thrown. Treating every error as a duplicate would try to fetch a row that was never created.
- **422 on payload mismatch:** reusing a key with a different amount or currency signals a client bug, so it is rejected rather than silently returning the original payment.
- **Service/controller split:** the service has no knowledge of HTTP and reports problems through a custom error (`IdempotencyConflictError`), while the controller decides the status code. This keeps the business logic testable in isolation.
- **Separate test database:** tests clear the table before each run, so they must never share a database with development data.

## Known limitations and roadmap

- **Duplicates while the first request is still processing** may receive a payment that is still `PENDING`, because the winning request has not finished updating it yet. The concurrency test verifies that exactly one row is created, not that every response is already final. Planned fix: a short wait-and-retry, or a `409` "in progress" response.
- **No crash recovery:** if the server dies after the insert but before the update, the payment stays `PENDING`. A background sweeper or retry mechanism is planned.
- **Payment processor is mocked**, with no simulated failures yet (`FAILED` status exists but is not produced).
- **Amounts** should be stored strictly as integer minor units (paise or cents) with stricter validation.
- **Currency validation** checks the format only, not against a list of supported currencies.
- Centralized error-handling middleware.