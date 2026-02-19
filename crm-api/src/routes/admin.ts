import { Router } from "express";
import { pool } from "../db/pool.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import { seedDatabase } from "../db/seed.js";

export const adminRouter = Router();
adminRouter.use(requireAuth);
adminRouter.use(requireAdmin);

adminRouter.post("/reset", async (_req, res) => {
  await seedDatabase(pool, { reset: true });
  return res.json({ ok: true });
});
