import { Router } from "express";
import { z } from "zod";
import { pool } from "../db/pool.js";
import { requireAdmin, requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { mapGoals } from "../utils/mappers.js";

const goalsSchema = z.object({
  revenueTarget: z.number().nonnegative(),
  salesTarget: z.number().int().nonnegative(),
  customersTarget: z.number().int().nonnegative(),
  visitsTarget: z.number().int().nonnegative(),
  sellerId: z.string().min(1).optional(),
});

export const goalsRouter = Router();
goalsRouter.use(requireAuth);

goalsRouter.get("/:month/sellers", async (req: AuthenticatedRequest, res) => {
  if (!req.user) return res.status(401).json({ message: "Nao autenticado" });
  if (req.user.role !== "admin") {
    return res.status(403).json({ message: "Acesso negado" });
  }

  const { month } = req.params;
  const { rows } = await pool.query(
    `
      SELECT sg.month, sg.seller_id, sg.revenue_target, sg.sales_target, sg.customers_target, sg.visits_target
      FROM seller_goals sg
      WHERE sg.month = $1
      ORDER BY sg.seller_id ASC
    `,
    [month],
  );

  return res.json(rows.map((row) => mapGoals(row as Record<string, unknown>)));
});

goalsRouter.get("/:month", async (req: AuthenticatedRequest, res) => {
  if (!req.user) return res.status(401).json({ message: "Nao autenticado" });

  const { month } = req.params;
  const sellerIdQuery = typeof req.query.sellerId === "string" ? req.query.sellerId : undefined;

  if (sellerIdQuery) {
    if (req.user.role !== "admin" && sellerIdQuery !== req.user.id) {
      return res.status(403).json({ message: "Acesso negado" });
    }

    const sellerExists = await pool.query(
      "SELECT id FROM users WHERE id = $1 AND role = 'seller' LIMIT 1",
      [sellerIdQuery],
    );
    if (sellerExists.rows.length === 0) {
      return res.status(404).json({ message: "Vendedor nao encontrado" });
    }

    const { rows } = await pool.query(
      `
        SELECT month, seller_id, revenue_target, sales_target, customers_target, visits_target
        FROM seller_goals
        WHERE month = $1 AND seller_id = $2
        LIMIT 1
      `,
      [month, sellerIdQuery],
    );

    if (rows.length === 0) {
      return res.json(zeroGoals(month, sellerIdQuery));
    }

    return res.json(mapGoals(rows[0] as Record<string, unknown>));
  }

  const { rows } = await pool.query(
    `
      SELECT month, revenue_target, sales_target, customers_target, visits_target
      FROM goals
      WHERE month = $1
      LIMIT 1
    `,
    [month],
  );

  if (rows.length === 0) {
    return res.json(zeroGoals(month));
  }

  return res.json(mapGoals(rows[0] as Record<string, unknown>));
});

goalsRouter.put("/:month", requireAdmin, async (req: AuthenticatedRequest, res) => {
  const parsed = goalsSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: "Dados de metas invalidos" });
  }

  const { month } = req.params;
  const sellerIdQuery = typeof req.query.sellerId === "string" ? req.query.sellerId : undefined;
  const sellerId = sellerIdQuery ?? parsed.data.sellerId;

  if (sellerId) {
    const sellerExists = await pool.query(
      "SELECT id FROM users WHERE id = $1 AND role = 'seller' LIMIT 1",
      [sellerId],
    );
    if (sellerExists.rows.length === 0) {
      return res.status(404).json({ message: "Vendedor nao encontrado" });
    }

    const { rows } = await pool.query(
      `
        INSERT INTO seller_goals (month, seller_id, revenue_target, sales_target, customers_target, visits_target)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (month, seller_id) DO UPDATE
          SET revenue_target = EXCLUDED.revenue_target,
              sales_target = EXCLUDED.sales_target,
              customers_target = EXCLUDED.customers_target,
              visits_target = EXCLUDED.visits_target
        RETURNING month, seller_id, revenue_target, sales_target, customers_target, visits_target
      `,
      [
        month,
        sellerId,
        parsed.data.revenueTarget,
        parsed.data.salesTarget,
        parsed.data.customersTarget,
        parsed.data.visitsTarget,
      ],
    );

    return res.json(mapGoals(rows[0] as Record<string, unknown>));
  }

  const { rows } = await pool.query(
    `
      INSERT INTO goals (month, revenue_target, sales_target, customers_target, visits_target)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (month) DO UPDATE
        SET revenue_target = EXCLUDED.revenue_target,
            sales_target = EXCLUDED.sales_target,
            customers_target = EXCLUDED.customers_target,
            visits_target = EXCLUDED.visits_target
      RETURNING month, revenue_target, sales_target, customers_target, visits_target
    `,
    [
      month,
      parsed.data.revenueTarget,
      parsed.data.salesTarget,
      parsed.data.customersTarget,
      parsed.data.visitsTarget,
    ],
  );

  return res.json(mapGoals(rows[0] as Record<string, unknown>));
});

const zeroGoals = (month: string, sellerId?: string) => ({
  month,
  sellerId,
  revenueTarget: 0,
  salesTarget: 0,
  customersTarget: 0,
  visitsTarget: 0,
});
