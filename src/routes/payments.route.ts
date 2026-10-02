import { Router } from "express";
import { handleCreatePayment } from "../controllers/payments.controller.js";

const router = Router();

router.post("/payments", handleCreatePayment);

export default router;