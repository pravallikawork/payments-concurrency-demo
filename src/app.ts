import express from "express";
import paymentsRoute from "./routes/payments.route.js";

const app = express();
app.use(express.json());

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.use(paymentsRoute);

app.listen(3000, () => {
  console.log("Server running on http://localhost:3000");
});