import { Router } from "express";
import { handleCreatePayment, handleGetPayment } from "../controllers/payments.controller.js";

const router = Router();

router.post("/payments", handleCreatePayment);

export default router;

router.get("/payments/:id", handleGetPayment);