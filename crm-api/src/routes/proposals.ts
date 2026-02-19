import { Router } from "express";
import { z } from "zod";
import { pool } from "../db/pool.js";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { generateId } from "../utils/ids.js";
import { mapProposal } from "../utils/mappers.js";

const proposalItemSchema = z.object({
  name: z.string().min(1),
  quantity: z.number().positive(),
  unitPrice: z.number().nonnegative(),
});

const proposalSchema = z.object({
  customerId: z.string().min(1),
  sellerId: z.string().min(1).optional(),
  title: z.string().min(3),
  status: z.enum(["Rascunho", "Enviada", "Aprovada", "Recusada"]).optional(),
  validUntil: z.string().datetime().optional(),
  discount: z.number().nonnegative().optional(),
  margin: z.number().min(0).max(100).optional(),
  notes: z.string().max(2000).optional(),
  items: z.array(proposalItemSchema).min(1),
});

export const proposalsRouter = Router();
proposalsRouter.use(requireAuth);

proposalsRouter.get("/", async (req: AuthenticatedRequest, res) => {
  const user = req.user;
  if (!user) return res.status(401).json({ message: "Nao autenticado" });

  const query =
    user.role === "admin"
      ? {
          text: `
            SELECT
              id, customer_id, seller_id, title, status, valid_until,
              discount, margin, subtotal, total, items, notes, created_at, updated_at
            FROM proposals
            ORDER BY updated_at DESC
          `,
          values: [] as unknown[],
        }
      : {
          text: `
            SELECT
              id, customer_id, seller_id, title, status, valid_until,
              discount, margin, subtotal, total, items, notes, created_at, updated_at
            FROM proposals
            WHERE seller_id = $1
            ORDER BY updated_at DESC
          `,
          values: [user.id],
        };

  const { rows } = await pool.query(query.text, query.values);
  return res.json(rows.map((row) => mapProposal(row as Record<string, unknown>)));
});

proposalsRouter.post("/", async (req: AuthenticatedRequest, res) => {
  const user = req.user;
  if (!user) return res.status(401).json({ message: "Nao autenticado" });

  const parsed = proposalSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: "Dados de proposta invalidos" });
  }

  const payload = parsed.data;
  const customer = await pool.query(
    `SELECT id, owner_id FROM customers WHERE id = $1 LIMIT 1`,
    [payload.customerId],
  );
  if (customer.rows.length === 0) {
    return res.status(404).json({ message: "Cliente nao encontrado" });
  }
  const customerOwnerId = (customer.rows[0] as Record<string, unknown>).owner_id
    ? String((customer.rows[0] as Record<string, unknown>).owner_id)
    : undefined;

  if (user.role !== "admin" && customerOwnerId !== user.id) {
    return res.status(403).json({ message: "Acesso negado ao cliente informado" });
  }

  const id = generateId("p");
  const sellerId =
    user.role === "admin"
      ? payload.sellerId ?? customerOwnerId ?? (await resolveSellerId(user.id))
      : user.id;
  const status = payload.status ?? "Rascunho";
  const discount = payload.discount ?? 0;
  const margin = payload.margin ?? 0;
  const subtotal = calculateSubtotal(payload.items);
  const total = calculateTotal(subtotal, discount, margin);

  const { rows } = await pool.query(
    `
      INSERT INTO proposals (
        id, customer_id, seller_id, title, status, valid_until,
        discount, margin, subtotal, total, items, notes, created_at, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12, NOW(), NOW())
      RETURNING
        id, customer_id, seller_id, title, status, valid_until,
        discount, margin, subtotal, total, items, notes, created_at, updated_at
    `,
    [
      id,
      payload.customerId,
      sellerId,
      payload.title,
      status,
      payload.validUntil ?? null,
      discount,
      margin,
      subtotal,
      total,
      JSON.stringify(payload.items),
      payload.notes ?? null,
    ],
  );

  return res.status(201).json(mapProposal(rows[0] as Record<string, unknown>));
});

proposalsRouter.put("/:id", async (req: AuthenticatedRequest, res) => {
  const user = req.user;
  if (!user) return res.status(401).json({ message: "Nao autenticado" });

  const parsed = proposalSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: "Dados de proposta invalidos" });
  }

  const currentQuery =
    user.role === "admin"
      ? {
          text: `
            SELECT
              id, customer_id, seller_id, title, status, valid_until,
              discount, margin, subtotal, total, items, notes, created_at, updated_at
            FROM proposals
            WHERE id = $1
            LIMIT 1
          `,
          values: [req.params.id],
        }
      : {
          text: `
            SELECT
              id, customer_id, seller_id, title, status, valid_until,
              discount, margin, subtotal, total, items, notes, created_at, updated_at
            FROM proposals
            WHERE id = $1 AND seller_id = $2
            LIMIT 1
          `,
          values: [req.params.id, user.id],
        };

  const current = await pool.query(currentQuery.text, currentQuery.values);
  if (current.rows.length === 0) {
    return res.status(404).json({ message: "Proposta nao encontrada" });
  }

  const row = current.rows[0] as Record<string, unknown>;
  const payload = parsed.data;

  if (payload.customerId) {
    const customer = await pool.query(
      `SELECT id, owner_id FROM customers WHERE id = $1 LIMIT 1`,
      [payload.customerId],
    );
    if (customer.rows.length === 0) {
      return res.status(404).json({ message: "Cliente nao encontrado" });
    }
    const ownerId = (customer.rows[0] as Record<string, unknown>).owner_id
      ? String((customer.rows[0] as Record<string, unknown>).owner_id)
      : undefined;
    if (user.role !== "admin" && ownerId !== user.id) {
      return res.status(403).json({ message: "Acesso negado ao cliente informado" });
    }
  }

  const items = payload.items ?? safeJsonArray(row.items);
  const subtotal = calculateSubtotal(items);
  const discount =
    payload.discount !== undefined ? payload.discount : Number(row.discount ?? 0);
  const margin = payload.margin !== undefined ? payload.margin : Number(row.margin ?? 0);
  const total = calculateTotal(subtotal, discount, margin);

  const sellerId =
    user.role === "admin"
      ? payload.sellerId ?? (row.seller_id ? String(row.seller_id) : await resolveSellerId(user.id))
      : user.id;

  const { rows } = await pool.query(
    `
      UPDATE proposals
      SET
        customer_id = $2,
        seller_id = $3,
        title = $4,
        status = $5,
        valid_until = $6,
        discount = $7,
        margin = $8,
        subtotal = $9,
        total = $10,
        items = $11::jsonb,
        notes = $12,
        updated_at = NOW()
      WHERE id = $1
      RETURNING
        id, customer_id, seller_id, title, status, valid_until,
        discount, margin, subtotal, total, items, notes, created_at, updated_at
    `,
    [
      req.params.id,
      payload.customerId ?? String(row.customer_id),
      sellerId,
      payload.title ?? String(row.title),
      payload.status ?? String(row.status),
      payload.validUntil ?? (row.valid_until ? new Date(String(row.valid_until)).toISOString() : null),
      discount,
      margin,
      subtotal,
      total,
      JSON.stringify(items),
      payload.notes ?? (row.notes ? String(row.notes) : null),
    ],
  );

  return res.json(mapProposal(rows[0] as Record<string, unknown>));
});

proposalsRouter.delete("/:id", async (req: AuthenticatedRequest, res) => {
  const user = req.user;
  if (!user) return res.status(401).json({ message: "Nao autenticado" });

  const query =
    user.role === "admin"
      ? {
          text: `DELETE FROM proposals WHERE id = $1`,
          values: [req.params.id],
        }
      : {
          text: `DELETE FROM proposals WHERE id = $1 AND seller_id = $2`,
          values: [req.params.id, user.id],
        };

  const result = await pool.query(query.text, query.values);
  if (result.rowCount === 0) {
    return res.status(404).json({ message: "Proposta nao encontrada" });
  }
  return res.status(204).send();
});

const calculateSubtotal = (items: Array<{ quantity: number; unitPrice: number }>) =>
  Number(items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0).toFixed(2));

const calculateTotal = (subtotal: number, discount: number, margin: number) => {
  const discounted = Math.max(subtotal - discount, 0);
  const withMargin = discounted * (1 + margin / 100);
  return Number(withMargin.toFixed(2));
};

const safeJsonArray = (value: unknown) => {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (item && typeof item === "object" ? (item as Record<string, unknown>) : {}))
    .map((item) => ({
      name: String(item.name ?? ""),
      quantity: Number(item.quantity ?? 0),
      unitPrice: Number(item.unitPrice ?? 0),
    }))
    .filter((item) => item.name.trim().length > 0 && item.quantity > 0);
};

const resolveSellerId = async (fallbackUserId: string) => {
  const { rows } = await pool.query(
    "SELECT id FROM users WHERE role = 'seller' ORDER BY name ASC LIMIT 1",
  );
  if (rows.length > 0) {
    return String((rows[0] as Record<string, unknown>).id);
  }
  return fallbackUserId;
};
