import { Router } from "express";
import { z } from "zod";
import { pool } from "../db/pool.js";
import { requireAdmin, requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { generateId } from "../utils/ids.js";
import { mapPipelineStage } from "../utils/mappers.js";

const stageSchema = z.object({
  name: z.string().min(2),
  probability: z.number().int().min(0).max(100),
  position: z.number().int().min(1).optional(),
  isWon: z.boolean().optional(),
  isLost: z.boolean().optional(),
  active: z.boolean().optional(),
});

const stageOrderSchema = z.object({
  stageIds: z.array(z.string().min(1)).min(1),
});

export const pipelineRouter = Router();
pipelineRouter.use(requireAuth);

pipelineRouter.get("/stages", async (_req: AuthenticatedRequest, res) => {
  const { rows } = await pool.query(
    `
      SELECT id, name, position, probability, is_won, is_lost, active
      FROM pipeline_stages
      ORDER BY position ASC, name ASC
    `,
  );

  return res.json(rows.map((row) => mapPipelineStage(row as Record<string, unknown>)));
});

pipelineRouter.post("/stages", requireAdmin, async (req, res) => {
  const parsed = stageSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: "Dados de etapa invalidos" });
  }
  if (parsed.data.isWon && parsed.data.isLost) {
    return res.status(400).json({ message: "A etapa nao pode ser ganha e perdida ao mesmo tempo" });
  }

  const id = generateId("stg");
  const position = parsed.data.position ?? (await getNextStagePosition());
  const isWon = parsed.data.isWon ?? false;
  const isLost = parsed.data.isLost ?? false;
  const active = parsed.data.active ?? true;

  await pool.query("BEGIN");
  try {
    if (isWon) {
      await pool.query(`UPDATE pipeline_stages SET is_won = FALSE WHERE is_won = TRUE`);
    }
    if (isLost) {
      await pool.query(`UPDATE pipeline_stages SET is_lost = FALSE WHERE is_lost = TRUE`);
    }

    const { rows } = await pool.query(
      `
        INSERT INTO pipeline_stages (id, name, position, probability, is_won, is_lost, active)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING id, name, position, probability, is_won, is_lost, active
      `,
      [id, parsed.data.name, position, parsed.data.probability, isWon, isLost, active],
    );

    await pool.query("COMMIT");
    return res.status(201).json(mapPipelineStage(rows[0] as Record<string, unknown>));
  } catch (error) {
    await pool.query("ROLLBACK");
    throw error;
  }
});

pipelineRouter.put("/stages/order", requireAdmin, async (req, res) => {
  const parsed = stageOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: "Ordem de etapas invalida" });
  }

  await pool.query("BEGIN");
  try {
    for (let i = 0; i < parsed.data.stageIds.length; i += 1) {
      const stageId = parsed.data.stageIds[i];
      await pool.query(`UPDATE pipeline_stages SET position = $2 WHERE id = $1`, [stageId, i + 1]);
    }
    await pool.query("COMMIT");
  } catch (error) {
    await pool.query("ROLLBACK");
    throw error;
  }

  const { rows } = await pool.query(
    `
      SELECT id, name, position, probability, is_won, is_lost, active
      FROM pipeline_stages
      ORDER BY position ASC, name ASC
    `,
  );
  return res.json(rows.map((row) => mapPipelineStage(row as Record<string, unknown>)));
});

pipelineRouter.put("/stages/:id", requireAdmin, async (req, res) => {
  const parsed = stageSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: "Dados de etapa invalidos" });
  }
  if (parsed.data.isWon && parsed.data.isLost) {
    return res.status(400).json({ message: "A etapa nao pode ser ganha e perdida ao mesmo tempo" });
  }

  const current = await pool.query(
    `
      SELECT id, name, position, probability, is_won, is_lost, active
      FROM pipeline_stages
      WHERE id = $1
      LIMIT 1
    `,
    [req.params.id],
  );

  if (current.rows.length === 0) {
    return res.status(404).json({ message: "Etapa nao encontrada" });
  }

  const row = current.rows[0] as Record<string, unknown>;
  const next = {
    name: parsed.data.name ?? String(row.name),
    probability: parsed.data.probability ?? Number(row.probability),
    position: parsed.data.position ?? Number(row.position),
    isWon: parsed.data.isWon ?? (row.is_won === true),
    isLost: parsed.data.isLost ?? (row.is_lost === true),
    active: parsed.data.active ?? (row.active === true),
  };

  if (next.isWon && next.isLost) {
    return res.status(400).json({ message: "A etapa nao pode ser ganha e perdida ao mesmo tempo" });
  }

  await pool.query("BEGIN");
  try {
    if (next.isWon) {
      await pool.query(`UPDATE pipeline_stages SET is_won = FALSE WHERE is_won = TRUE AND id <> $1`, [
        req.params.id,
      ]);
    }
    if (next.isLost) {
      await pool.query(
        `UPDATE pipeline_stages SET is_lost = FALSE WHERE is_lost = TRUE AND id <> $1`,
        [req.params.id],
      );
    }

    const { rows } = await pool.query(
      `
        UPDATE pipeline_stages
        SET
          name = $2,
          position = $3,
          probability = $4,
          is_won = $5,
          is_lost = $6,
          active = $7
        WHERE id = $1
        RETURNING id, name, position, probability, is_won, is_lost, active
      `,
      [
        req.params.id,
        next.name,
        next.position,
        next.probability,
        next.isWon,
        next.isLost,
        next.active,
      ],
    );

    await pool.query("COMMIT");
    return res.json(mapPipelineStage(rows[0] as Record<string, unknown>));
  } catch (error) {
    await pool.query("ROLLBACK");
    throw error;
  }
});

pipelineRouter.delete("/stages/:id", requireAdmin, async (req, res) => {
  const stageRef = await pool.query(
    `SELECT id, is_won, is_lost FROM pipeline_stages WHERE id = $1 LIMIT 1`,
    [req.params.id],
  );
  if (stageRef.rows.length === 0) {
    return res.status(404).json({ message: "Etapa nao encontrada" });
  }

  const stageRow = stageRef.rows[0] as Record<string, unknown>;
  if (stageRow.is_won === true || stageRow.is_lost === true) {
    return res.status(400).json({ message: "Etapas de ganho/perda nao podem ser removidas" });
  }

  const usage = await pool.query(`SELECT COUNT(*)::int AS total FROM sales WHERE stage_id = $1`, [
    req.params.id,
  ]);
  const total = Number((usage.rows[0] as { total?: number | string } | undefined)?.total ?? 0);
  if (total > 0) {
    return res.status(409).json({
      message: "Etapa em uso por vendas existentes. Realoque as vendas antes de excluir.",
    });
  }

  await pool.query(`DELETE FROM pipeline_stages WHERE id = $1`, [req.params.id]);
  return res.status(204).send();
});

const getNextStagePosition = async () => {
  const { rows } = await pool.query(
    "SELECT COALESCE(MAX(position), 0)::int AS max_position FROM pipeline_stages",
  );
  const maxPosition = Number(
    (rows[0] as { max_position?: number | string } | undefined)?.max_position ?? 0,
  );
  return maxPosition + 1;
};
