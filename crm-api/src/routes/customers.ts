import { Router } from "express";
import { z } from "zod";
import { pool } from "../db/pool.js";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { generateId } from "../utils/ids.js";
import { mapCustomer, mapCustomerNote, mapTimelineEvent } from "../utils/mappers.js";

const customerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(5),
  createdAt: z.string().datetime().optional(),
  ownerId: z.string().min(1).optional(),
});

const noteSchema = z.object({
  note: z.string().min(3).max(2000),
});

export const customersRouter = Router();
customersRouter.use(requireAuth);

customersRouter.get("/", async (req: AuthenticatedRequest, res) => {
  const user = req.user;
  if (!user) return res.status(401).json({ message: "Nao autenticado" });

  const query =
    user.role === "admin"
      ? {
          text: "SELECT id, name, email, phone, created_at, owner_id FROM customers ORDER BY created_at DESC, name ASC",
          values: [] as unknown[],
        }
      : {
          text: "SELECT id, name, email, phone, created_at, owner_id FROM customers WHERE owner_id = $1 ORDER BY created_at DESC, name ASC",
          values: [user.id],
        };

  const { rows } = await pool.query(query.text, query.values);
  return res.json(rows.map((row) => mapCustomer(row as Record<string, unknown>)));
});

customersRouter.get("/:id/timeline", async (req: AuthenticatedRequest, res) => {
  const user = req.user;
  if (!user) return res.status(401).json({ message: "Nao autenticado" });

  const access = await ensureCustomerAccess(user.id, user.role === "admin", req.params.id);
  if (!access) {
    return res.status(404).json({ message: "Cliente nao encontrado" });
  }

  const { rows } = await pool.query(
    `
      SELECT
        id,
        customer_id,
        type,
        date,
        title,
        description,
        amount,
        status,
        metadata
      FROM (
        SELECT
          'evt-c-' || c.id AS id,
          c.id AS customer_id,
          'customer_created' AS type,
          c.created_at AS date,
          'Cliente cadastrado' AS title,
          c.name AS description,
          NULL::numeric AS amount,
          NULL::text AS status,
          jsonb_build_object('email', c.email, 'phone', c.phone) AS metadata
        FROM customers c
        WHERE c.id = $1

        UNION ALL

        SELECT
          'evt-s-' || s.id AS id,
          s.customer_id,
          'sale' AS type,
          s.date AS date,
          'Venda ' || s.status AS title,
          CASE
            WHEN array_length(s.items, 1) > 0 THEN array_to_string(s.items, ', ')
            ELSE NULL
          END AS description,
          s.amount AS amount,
          s.status AS status,
          jsonb_build_object(
            'saleId', s.id,
            'stageId', s.stage_id,
            'probability', s.probability,
            'expectedCloseDate', s.expected_close_date
          ) AS metadata
        FROM sales s
        WHERE s.customer_id = $1

        UNION ALL

        SELECT
          'evt-a-' || a.id AS id,
          a.customer_id,
          'activity' AS type,
          a.date AS date,
          a.type AS title,
          a.notes AS description,
          NULL::numeric AS amount,
          NULL::text AS status,
          jsonb_build_object('activityId', a.id, 'sellerId', a.seller_id) AS metadata
        FROM activities a
        WHERE a.customer_id = $1

        UNION ALL

        SELECT
          'evt-p-' || p.id AS id,
          p.customer_id,
          'proposal' AS type,
          p.updated_at AS date,
          'Proposta ' || p.status AS title,
          p.title AS description,
          p.total AS amount,
          p.status AS status,
          jsonb_build_object(
            'proposalId', p.id,
            'validUntil', p.valid_until,
            'discount', p.discount,
            'margin', p.margin
          ) AS metadata
        FROM proposals p
        WHERE p.customer_id = $1

        UNION ALL

        SELECT
          'evt-n-' || n.id AS id,
          n.customer_id,
          'note' AS type,
          n.created_at AS date,
          'Observacao interna' AS title,
          n.note AS description,
          NULL::numeric AS amount,
          NULL::text AS status,
          jsonb_build_object('noteId', n.id, 'sellerId', n.seller_id) AS metadata
        FROM customer_notes n
        WHERE n.customer_id = $1
      ) timeline
      ORDER BY date DESC
    `,
    [req.params.id],
  );

  return res.json(rows.map((row) => mapTimelineEvent(row as Record<string, unknown>)));
});

customersRouter.get("/:id/notes", async (req: AuthenticatedRequest, res) => {
  const user = req.user;
  if (!user) return res.status(401).json({ message: "Nao autenticado" });

  const access = await ensureCustomerAccess(user.id, user.role === "admin", req.params.id);
  if (!access) {
    return res.status(404).json({ message: "Cliente nao encontrado" });
  }

  const { rows } = await pool.query(
    `
      SELECT id, customer_id, seller_id, note, created_at
      FROM customer_notes
      WHERE customer_id = $1
      ORDER BY created_at DESC
    `,
    [req.params.id],
  );
  return res.json(rows.map((row) => mapCustomerNote(row as Record<string, unknown>)));
});

customersRouter.post("/:id/notes", async (req: AuthenticatedRequest, res) => {
  const user = req.user;
  if (!user) return res.status(401).json({ message: "Nao autenticado" });

  const parsed = noteSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: "Dados de observacao invalidos" });
  }

  const access = await ensureCustomerAccess(user.id, user.role === "admin", req.params.id);
  if (!access) {
    return res.status(404).json({ message: "Cliente nao encontrado" });
  }

  const id = generateId("n");
  const { rows } = await pool.query(
    `
      INSERT INTO customer_notes (id, customer_id, seller_id, note, created_at)
      VALUES ($1, $2, $3, $4, NOW())
      RETURNING id, customer_id, seller_id, note, created_at
    `,
    [id, req.params.id, user.id, parsed.data.note],
  );

  return res.status(201).json(mapCustomerNote(rows[0] as Record<string, unknown>));
});

customersRouter.delete("/:id/notes/:noteId", async (req: AuthenticatedRequest, res) => {
  const user = req.user;
  if (!user) return res.status(401).json({ message: "Nao autenticado" });

  const access = await ensureCustomerAccess(user.id, user.role === "admin", req.params.id);
  if (!access) {
    return res.status(404).json({ message: "Cliente nao encontrado" });
  }

  const query =
    user.role === "admin"
      ? {
          text: `DELETE FROM customer_notes WHERE id = $1 AND customer_id = $2`,
          values: [req.params.noteId, req.params.id],
        }
      : {
          text: `DELETE FROM customer_notes WHERE id = $1 AND customer_id = $2 AND seller_id = $3`,
          values: [req.params.noteId, req.params.id, user.id],
        };

  const deleted = await pool.query(query.text, query.values);
  if (deleted.rowCount === 0) {
    return res.status(404).json({ message: "Observacao nao encontrada" });
  }
  return res.status(204).send();
});

customersRouter.get("/:id", async (req: AuthenticatedRequest, res) => {
  const user = req.user;
  if (!user) return res.status(401).json({ message: "Nao autenticado" });

  const query =
    user.role === "admin"
      ? {
          text: "SELECT id, name, email, phone, created_at, owner_id FROM customers WHERE id = $1 LIMIT 1",
          values: [req.params.id],
        }
      : {
          text: "SELECT id, name, email, phone, created_at, owner_id FROM customers WHERE id = $1 AND owner_id = $2 LIMIT 1",
          values: [req.params.id, user.id],
        };

  const { rows } = await pool.query(query.text, query.values);
  if (rows.length === 0) {
    return res.status(404).json({ message: "Cliente nao encontrado" });
  }
  return res.json(mapCustomer(rows[0] as Record<string, unknown>));
});

customersRouter.post("/", async (req: AuthenticatedRequest, res) => {
  const user = req.user;
  if (!user) return res.status(401).json({ message: "Nao autenticado" });

  const parsed = customerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: "Dados de cliente invalidos" });
  }

  const id = generateId("c");
  const createdAt = parsed.data.createdAt ?? new Date().toISOString();
  const ownerId =
    user.role === "admin" ? await resolveOwnerId(parsed.data.ownerId, user.id) : user.id;

  const { rows } = await pool.query(
    `
      INSERT INTO customers (id, name, email, phone, created_at, owner_id)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING id, name, email, phone, created_at, owner_id
    `,
    [id, parsed.data.name, parsed.data.email, parsed.data.phone, createdAt, ownerId],
  );

  return res.status(201).json(mapCustomer(rows[0] as Record<string, unknown>));
});

customersRouter.put("/:id", async (req: AuthenticatedRequest, res) => {
  const user = req.user;
  if (!user) return res.status(401).json({ message: "Nao autenticado" });

  const parsed = customerSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: "Dados de cliente invalidos" });
  }

  const currentQuery =
    user.role === "admin"
      ? {
          text: "SELECT id, name, email, phone, created_at, owner_id FROM customers WHERE id = $1 LIMIT 1",
          values: [req.params.id],
        }
      : {
          text: "SELECT id, name, email, phone, created_at, owner_id FROM customers WHERE id = $1 AND owner_id = $2 LIMIT 1",
          values: [req.params.id, user.id],
        };

  const current = await pool.query(currentQuery.text, currentQuery.values);
  if (current.rows.length === 0) {
    return res.status(404).json({ message: "Cliente nao encontrado" });
  }

  const row = current.rows[0] as Record<string, unknown>;
  const payload = parsed.data;
  const ownerId =
    user.role === "admin"
      ? await resolveOwnerId(payload.ownerId ?? String(row.owner_id ?? ""), user.id)
      : user.id;

  const { rows } = await pool.query(
    `
      UPDATE customers
      SET name = $2, email = $3, phone = $4, created_at = $5, owner_id = $6
      WHERE id = $1
      RETURNING id, name, email, phone, created_at, owner_id
    `,
    [
      req.params.id,
      payload.name ?? String(row.name),
      payload.email ?? String(row.email),
      payload.phone ?? String(row.phone),
      payload.createdAt ?? new Date(String(row.created_at)).toISOString(),
      ownerId,
    ],
  );

  return res.json(mapCustomer(rows[0] as Record<string, unknown>));
});

customersRouter.delete("/:id", async (req: AuthenticatedRequest, res) => {
  const user = req.user;
  if (!user) return res.status(401).json({ message: "Nao autenticado" });

  const query =
    user.role === "admin"
      ? {
          text: "DELETE FROM customers WHERE id = $1",
          values: [req.params.id],
        }
      : {
          text: "DELETE FROM customers WHERE id = $1 AND owner_id = $2",
          values: [req.params.id, user.id],
        };

  const deleted = await pool.query(query.text, query.values);
  if (deleted.rowCount === 0) {
    return res.status(404).json({ message: "Cliente nao encontrado" });
  }
  return res.status(204).send();
});

const resolveOwnerId = async (requestedOwnerId: string | undefined, fallbackUserId: string) => {
  if (requestedOwnerId) return requestedOwnerId;

  const { rows } = await pool.query(
    "SELECT id FROM users WHERE role = 'seller' ORDER BY name ASC LIMIT 1",
  );
  if (rows.length > 0) {
    return String((rows[0] as Record<string, unknown>).id);
  }

  return fallbackUserId;
};

const ensureCustomerAccess = async (userId: string, isAdmin: boolean, customerId: string) => {
  const query = isAdmin
    ? {
        text: `SELECT id, owner_id FROM customers WHERE id = $1 LIMIT 1`,
        values: [customerId],
      }
    : {
        text: `SELECT id, owner_id FROM customers WHERE id = $1 AND owner_id = $2 LIMIT 1`,
        values: [customerId, userId],
      };
  const { rows } = await pool.query(query.text, query.values);
  if (rows.length === 0) return null;
  return rows[0] as Record<string, unknown>;
};