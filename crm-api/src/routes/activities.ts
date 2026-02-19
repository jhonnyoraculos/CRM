import { Router } from "express";
import { z } from "zod";
import { pool } from "../db/pool.js";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { generateId } from "../utils/ids.js";
import { mapActivity } from "../utils/mappers.js";

const activitySchema = z.object({
  customerId: z.string().min(1),
  sellerId: z.string().min(1).optional(),
  type: z.string().min(2),
  date: z.string().datetime(),
  notes: z.string().optional(),
});

export const activitiesRouter = Router();
activitiesRouter.use(requireAuth);

activitiesRouter.get("/", async (req: AuthenticatedRequest, res) => {
  const user = req.user;
  if (!user) return res.status(401).json({ message: "Nao autenticado" });

  const query =
    user.role === "admin"
      ? {
          text: "SELECT id, customer_id, seller_id, type, date, notes FROM activities ORDER BY date ASC",
          values: [] as unknown[],
        }
      : {
          text: "SELECT id, customer_id, seller_id, type, date, notes FROM activities WHERE seller_id = $1 ORDER BY date ASC",
          values: [user.id],
        };

  const { rows } = await pool.query(query.text, query.values);
  return res.json(rows.map((row) => mapActivity(row as Record<string, unknown>)));
});

activitiesRouter.post("/", async (req: AuthenticatedRequest, res) => {
  const user = req.user;
  if (!user) return res.status(401).json({ message: "Nao autenticado" });

  const parsed = activitySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: "Dados de atividade invalidos" });
  }

  const customer = await pool.query(
    "SELECT id, owner_id FROM customers WHERE id = $1 LIMIT 1",
    [parsed.data.customerId],
  );
  if (customer.rows.length === 0) {
    return res.status(404).json({ message: "Cliente nao encontrado" });
  }

  const ownerId = String((customer.rows[0] as Record<string, unknown>).owner_id ?? "");
  if (user.role !== "admin" && ownerId !== user.id) {
    return res.status(403).json({ message: "Acesso negado" });
  }

  const id = generateId("a");
  const defaultSellerId = ownerId || (await resolveSellerId(user.id));
  const sellerId =
    user.role === "admin"
      ? parsed.data.sellerId ?? defaultSellerId
      : user.id;

  const { rows } = await pool.query(
    `
      INSERT INTO activities (id, customer_id, seller_id, type, date, notes)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING id, customer_id, seller_id, type, date, notes
    `,
    [
      id,
      parsed.data.customerId,
      sellerId,
      parsed.data.type,
      parsed.data.date,
      parsed.data.notes ?? null,
    ],
  );

  return res.status(201).json(mapActivity(rows[0] as Record<string, unknown>));
});

activitiesRouter.put("/:id", async (req: AuthenticatedRequest, res) => {
  const user = req.user;
  if (!user) return res.status(401).json({ message: "Nao autenticado" });

  const parsed = activitySchema.partial().safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: "Dados de atividade invalidos" });
  }

  const currentQuery =
    user.role === "admin"
      ? {
          text: "SELECT id, customer_id, seller_id, type, date, notes FROM activities WHERE id = $1 LIMIT 1",
          values: [req.params.id],
        }
      : {
          text: "SELECT id, customer_id, seller_id, type, date, notes FROM activities WHERE id = $1 AND seller_id = $2 LIMIT 1",
          values: [req.params.id, user.id],
        };

  const current = await pool.query(currentQuery.text, currentQuery.values);
  if (current.rows.length === 0) {
    return res.status(404).json({ message: "Atividade nao encontrada" });
  }

  const row = current.rows[0] as Record<string, unknown>;
  const nextCustomerId = parsed.data.customerId ?? String(row.customer_id);
  const customer = await pool.query(
    "SELECT id, owner_id FROM customers WHERE id = $1 LIMIT 1",
    [nextCustomerId],
  );
  if (customer.rows.length === 0) {
    return res.status(404).json({ message: "Cliente nao encontrado" });
  }

  const ownerId = String((customer.rows[0] as Record<string, unknown>).owner_id ?? "");
  if (user.role !== "admin" && ownerId !== user.id) {
    return res.status(403).json({ message: "Acesso negado" });
  }

  const existingSellerId = String(row.seller_id ?? "");
  const defaultSellerId = existingSellerId || ownerId || (await resolveSellerId(user.id));
  const sellerId =
    user.role === "admin"
      ? parsed.data.sellerId ?? defaultSellerId
      : user.id;

  const payload = parsed.data;
  const { rows } = await pool.query(
    `
      UPDATE activities
      SET customer_id = $2, seller_id = $3, type = $4, date = $5, notes = $6
      WHERE id = $1
      RETURNING id, customer_id, seller_id, type, date, notes
    `,
    [
      req.params.id,
      nextCustomerId,
      sellerId,
      payload.type ?? String(row.type),
      payload.date ?? new Date(String(row.date)).toISOString(),
      payload.notes ?? (row.notes ? String(row.notes) : null),
    ],
  );

  return res.json(mapActivity(rows[0] as Record<string, unknown>));
});

activitiesRouter.delete("/:id", async (req: AuthenticatedRequest, res) => {
  const user = req.user;
  if (!user) return res.status(401).json({ message: "Nao autenticado" });

  const query =
    user.role === "admin"
      ? {
          text: "DELETE FROM activities WHERE id = $1",
          values: [req.params.id],
        }
      : {
          text: "DELETE FROM activities WHERE id = $1 AND seller_id = $2",
          values: [req.params.id, user.id],
        };

  const deleted = await pool.query(query.text, query.values);
  if (deleted.rowCount === 0) {
    return res.status(404).json({ message: "Atividade nao encontrada" });
  }
  return res.status(204).send();
});

const resolveSellerId = async (fallbackUserId: string) => {
  const { rows } = await pool.query(
    "SELECT id FROM users WHERE role = 'seller' ORDER BY name ASC LIMIT 1",
  );
  if (rows.length > 0) {
    return String((rows[0] as Record<string, unknown>).id);
  }
  return fallbackUserId;
};
