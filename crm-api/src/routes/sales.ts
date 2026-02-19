import { Router } from "express";
import { z } from "zod";
import { pool } from "../db/pool.js";
import { requireAdmin, requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { generateId } from "../utils/ids.js";
import { mapSale } from "../utils/mappers.js";

const saleSchema = z.object({
  customerId: z.string().min(1),
  sellerId: z.string().min(1).optional(),
  amount: z.number().nonnegative(),
  status: z.enum(["Em andamento", "Fechada", "Perdida"]).optional(),
  stageId: z.string().min(1).optional(),
  probability: z.number().int().min(0).max(100).optional(),
  expectedCloseDate: z.string().datetime().optional(),
  date: z.string().datetime(),
  items: z.array(z.string().min(1)).optional(),
});

type SaleStatus = "Em andamento" | "Fechada" | "Perdida";

const defaultStageByStatus: Record<SaleStatus, string> = {
  "Em andamento": "stg-qualificacao",
  Fechada: "stg-fechada",
  Perdida: "stg-perdida",
};

type StageRow = {
  id: string;
  probability: number;
  is_won: boolean;
  is_lost: boolean;
};

export const salesRouter = Router();
salesRouter.use(requireAuth);

salesRouter.get("/", async (req: AuthenticatedRequest, res) => {
  const user = req.user;
  if (!user) return res.status(401).json({ message: "Nao autenticado" });

  const query =
    user.role === "admin"
      ? {
          text: `
            SELECT
              s.id,
              s.customer_id,
              s.seller_id,
              s.amount,
              s.status,
              s.date,
              s.items,
              s.stage_id,
              s.expected_close_date,
              COALESCE(s.probability, ps.probability, 0) AS probability,
              ps.name AS stage_name,
              ps.position AS stage_position
            FROM sales s
            LEFT JOIN pipeline_stages ps ON ps.id = s.stage_id
            ORDER BY s.date DESC
          `,
          values: [] as unknown[],
        }
      : {
          text: `
            SELECT
              s.id,
              s.customer_id,
              s.seller_id,
              s.amount,
              s.status,
              s.date,
              s.items,
              s.stage_id,
              s.expected_close_date,
              COALESCE(s.probability, ps.probability, 0) AS probability,
              ps.name AS stage_name,
              ps.position AS stage_position
            FROM sales s
            LEFT JOIN pipeline_stages ps ON ps.id = s.stage_id
            WHERE s.seller_id = $1
            ORDER BY s.date DESC
          `,
          values: [user.id],
        };

  const { rows } = await pool.query(query.text, query.values);
  return res.json(rows.map((row) => mapSale(row as Record<string, unknown>)));
});

salesRouter.post("/", requireAdmin, async (req: AuthenticatedRequest, res) => {
  const parsed = saleSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: "Dados de venda invalidos" });
  }

  const payload = parsed.data;
  const id = generateId("s");
  const sellerId = payload.sellerId ?? (await resolveSellerId(req.user?.id ?? "u-admin"));
  const payloadStatus = normalizeStatus(payload.status);
  const stageId = payload.stageId ?? defaultStageByStatus[payloadStatus];
  const stage = await resolveStage(stageId);

  if (stageId && !stage) {
    return res.status(400).json({ message: "Etapa do funil invalida" });
  }

  const status = resolveStatus(payloadStatus, stage);
  const probability = payload.probability ?? stage?.probability ?? probabilityByStatus(status);
  const expectedCloseDate =
    payload.expectedCloseDate ??
    (status === "Em andamento"
      ? new Date(new Date(payload.date).getTime() + 15 * 24 * 60 * 60 * 1000).toISOString()
      : payload.date);

  const { rows } = await pool.query(
    `
      INSERT INTO sales (
        id,
        customer_id,
        seller_id,
        amount,
        status,
        date,
        stage_id,
        expected_close_date,
        probability,
        items
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING id, customer_id, seller_id, amount, status, date, stage_id, expected_close_date, probability, items
    `,
    [
      id,
      payload.customerId,
      sellerId,
      payload.amount,
      status,
      payload.date,
      stage?.id ?? stageId ?? null,
      expectedCloseDate,
      probability,
      payload.items ?? [],
    ],
  );

  const result = await pool.query(
    `
      SELECT
        s.id,
        s.customer_id,
        s.seller_id,
        s.amount,
        s.status,
        s.date,
        s.items,
        s.stage_id,
        s.expected_close_date,
        COALESCE(s.probability, ps.probability, 0) AS probability,
        ps.name AS stage_name,
        ps.position AS stage_position
      FROM sales s
      LEFT JOIN pipeline_stages ps ON ps.id = s.stage_id
      WHERE s.id = $1
      LIMIT 1
    `,
    [String((rows[0] as Record<string, unknown>).id)],
  );

  return res.status(201).json(mapSale(result.rows[0] as Record<string, unknown>));
});

salesRouter.put("/:id", requireAdmin, async (req: AuthenticatedRequest, res) => {
  const parsed = saleSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: "Dados de venda invalidos" });
  }

  const current = await pool.query(
    `
      SELECT id, customer_id, seller_id, amount, status, date, stage_id, expected_close_date, probability, items
      FROM sales
      WHERE id = $1
      LIMIT 1
    `,
    [req.params.id],
  );

  if (current.rows.length === 0) {
    return res.status(404).json({ message: "Venda nao encontrada" });
  }

  const row = current.rows[0] as Record<string, unknown>;
  const payload = parsed.data;
  const sellerId =
    payload.sellerId ??
    (row.seller_id ? String(row.seller_id) : await resolveSellerId(req.user?.id ?? "u-admin"));

  const incomingStatus = normalizeStatus(payload.status ?? String(row.status));
  const stageIdFromPayload =
    payload.stageId ??
    (row.stage_id ? String(row.stage_id) : defaultStageByStatus[incomingStatus] ?? "stg-qualificacao");
  const stage = await resolveStage(stageIdFromPayload);
  if (stageIdFromPayload && !stage) {
    return res.status(400).json({ message: "Etapa do funil invalida" });
  }

  const status = resolveStatus(incomingStatus, stage);
  const probability =
    payload.probability ??
    (row.probability !== null && row.probability !== undefined
      ? Number(row.probability)
      : stage?.probability ?? probabilityByStatus(status));
  const baseDate = payload.date ?? new Date(String(row.date)).toISOString();
  const expectedCloseDate =
    payload.expectedCloseDate ??
    (row.expected_close_date
      ? new Date(String(row.expected_close_date)).toISOString()
      : status === "Em andamento"
        ? new Date(new Date(baseDate).getTime() + 15 * 24 * 60 * 60 * 1000).toISOString()
        : baseDate);

  await pool.query(
    `
      UPDATE sales
      SET
        customer_id = $2,
        seller_id = $3,
        amount = $4,
        status = $5,
        date = $6,
        stage_id = $7,
        expected_close_date = $8,
        probability = $9,
        items = $10
      WHERE id = $1
    `,
    [
      req.params.id,
      payload.customerId ?? String(row.customer_id),
      sellerId,
      payload.amount ?? Number(row.amount),
      status,
      baseDate,
      stage?.id ?? stageIdFromPayload ?? null,
      expectedCloseDate,
      probability,
      payload.items ?? (Array.isArray(row.items) ? row.items : []),
    ],
  );

  const result = await pool.query(
    `
      SELECT
        s.id,
        s.customer_id,
        s.seller_id,
        s.amount,
        s.status,
        s.date,
        s.items,
        s.stage_id,
        s.expected_close_date,
        COALESCE(s.probability, ps.probability, 0) AS probability,
        ps.name AS stage_name,
        ps.position AS stage_position
      FROM sales s
      LEFT JOIN pipeline_stages ps ON ps.id = s.stage_id
      WHERE s.id = $1
      LIMIT 1
    `,
    [req.params.id],
  );

  return res.json(mapSale(result.rows[0] as Record<string, unknown>));
});

salesRouter.delete("/:id", requireAdmin, async (req, res) => {
  const deleted = await pool.query(`DELETE FROM sales WHERE id = $1`, [req.params.id]);
  if (deleted.rowCount === 0) {
    return res.status(404).json({ message: "Venda nao encontrada" });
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

const resolveStage = async (stageId?: string): Promise<StageRow | null> => {
  if (!stageId) return null;
  const { rows } = await pool.query(
    `
      SELECT id, probability, is_won, is_lost
      FROM pipeline_stages
      WHERE id = $1
      LIMIT 1
    `,
    [stageId],
  );
  if (rows.length === 0) return null;
  const row = rows[0] as Record<string, unknown>;
  return {
    id: String(row.id),
    probability: Number(row.probability ?? 0),
    is_won: row.is_won === true,
    is_lost: row.is_lost === true,
  };
};

const resolveStatus = (currentStatus: SaleStatus, stage: StageRow | null): SaleStatus => {
  if (!stage) return currentStatus;
  if (stage.is_won) return "Fechada";
  if (stage.is_lost) return "Perdida";
  return "Em andamento";
};

const probabilityByStatus = (status: SaleStatus) => {
  if (status === "Fechada") return 100;
  if (status === "Perdida") return 0;
  return 20;
};

const normalizeStatus = (status?: string): SaleStatus => {
  if (status === "Fechada") return "Fechada";
  if (status === "Perdida") return "Perdida";
  return "Em andamento";
};
