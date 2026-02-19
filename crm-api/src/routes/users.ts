import { Router } from "express";
import { z } from "zod";
import { pool } from "../db/pool.js";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { mapUser } from "../utils/mappers.js";

export const usersRouter = Router();
usersRouter.use(requireAuth);

const MAX_AVATAR_LENGTH = 3_000_000;
const DATA_IMAGE_REGEX = /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/;

const isValidAvatar = (value: string) => {
  if (!value) return true;

  if (value.startsWith("data:image/")) {
    return DATA_IMAGE_REGEX.test(value);
  }

  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

const profileSchema = z.object({
  nickname: z
    .string()
    .trim()
    .min(2, "Nickname precisa ter ao menos 2 caracteres")
    .max(40, "Nickname muito longo")
    .nullable()
    .optional(),
  avatarUrl: z
    .string()
    .trim()
    .max(MAX_AVATAR_LENGTH, "Imagem muito grande")
    .refine(
      (value) => isValidAvatar(value),
      "Foto invalida. Envie uma imagem suportada.",
    )
    .nullable()
    .optional(),
});

usersRouter.get("/me", async (req: AuthenticatedRequest, res) => {
  if (!req.user) {
    return res.status(401).json({ message: "Nao autenticado" });
  }

  const { rows } = await pool.query(
    `SELECT id, name, email, role, nickname, avatar_url FROM users WHERE id = $1 LIMIT 1`,
    [req.user.id],
  );

  if (rows.length === 0) {
    return res.status(404).json({ message: "Usuario nao encontrado" });
  }

  return res.json(mapUser(rows[0] as Record<string, unknown>));
});

usersRouter.put("/me", async (req: AuthenticatedRequest, res) => {
  if (!req.user) {
    return res.status(401).json({ message: "Nao autenticado" });
  }

  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return res.status(400).json({ message: issue?.message ?? "Dados de perfil invalidos" });
  }

  const nickname =
    parsed.data.nickname === undefined
      ? undefined
      : parsed.data.nickname && parsed.data.nickname.length > 0
        ? parsed.data.nickname
        : null;
  const avatarUrl =
    parsed.data.avatarUrl === undefined
      ? undefined
      : parsed.data.avatarUrl && parsed.data.avatarUrl.length > 0
        ? parsed.data.avatarUrl
        : null;

  const current = await pool.query(
    `SELECT id, name, email, role, nickname, avatar_url FROM users WHERE id = $1 LIMIT 1`,
    [req.user.id],
  );

  if (current.rows.length === 0) {
    return res.status(404).json({ message: "Usuario nao encontrado" });
  }

  const row = current.rows[0] as Record<string, unknown>;
  const { rows } = await pool.query(
    `
      UPDATE users
      SET nickname = $2, avatar_url = $3
      WHERE id = $1
      RETURNING id, name, email, role, nickname, avatar_url
    `,
    [
      req.user.id,
      nickname === undefined ? (row.nickname ? String(row.nickname) : null) : nickname,
      avatarUrl === undefined ? (row.avatar_url ? String(row.avatar_url) : null) : avatarUrl,
    ],
  );

  return res.json(mapUser(rows[0] as Record<string, unknown>));
});

usersRouter.get("/sellers", async (req: AuthenticatedRequest, res) => {
  if (!req.user) {
    return res.status(401).json({ message: "Nao autenticado" });
  }

  if (req.user.role !== "admin") {
    return res.status(403).json({ message: "Acesso negado" });
  }

  const { rows } = await pool.query(
    `SELECT id, name, email, role, nickname, avatar_url FROM users WHERE role = 'seller' ORDER BY name ASC`,
  );

  return res.json(rows.map((row) => mapUser(row as Record<string, unknown>)));
});
