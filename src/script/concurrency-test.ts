async function sendPayment() {
  const response = await fetch("http://localhost:3000/payments", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": "concurrent-test-key",
    },
    body: JSON.stringify({ amount: 500, currency: "INR" }),
  });
  return response.json();
}

async function runTest() {
  const numberOfRequests = 20;

  const requests = [];
  for (let i = 0; i < numberOfRequests; i++) {
    requests.push(sendPayment());
  }

  const results = await Promise.all(requests);

  const uniqueIds = new Set(results.map((r) => r.id));

  console.log(`Sent ${numberOfRequests} concurrent requests.`);
  console.log(`Unique payment IDs returned: ${uniqueIds.size}`);
  console.log(uniqueIds.size === 1 ? "PASS — only one payment was created" : "FAIL — duplicate payments were created!");
}

runTest();