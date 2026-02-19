import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { env } from "../config/env.js";
import { pool } from "../db/pool.js";
import { requireAuth, signAccessToken, type AuthenticatedRequest } from "../middleware/auth.js";
import { clearLoginFailures, getLockRemainingMs, getLoginGuardKey, registerLoginFailure } from "../utils/loginGuard.js";
import { mapUser } from "../utils/mappers.js";

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(6).max(200),
});

export const authRouter = Router();
const DUMMY_PASSWORD_HASH = bcrypt.hashSync("crm-invalid-password", 10);

authRouter.post("/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: "Dados de login invalidos" });
  }

  const { password } = parsed.data;
  const email = parsed.data.email.toLowerCase();
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const key = getLoginGuardKey(email, ip);
  const lockRemainingMs = getLockRemainingMs(key, {
    maxAttempts: env.loginMaxAttempts,
    windowMs: env.loginWindowMs,
    lockMs: env.loginLockMs,
  });

  if (lockRemainingMs > 0) {
    res.setHeader("Retry-After", Math.ceil(lockRemainingMs / 1000).toString());
    return res.status(429).json({
      message: "Muitas tentativas. Aguarde alguns minutos e tente novamente.",
    });
  }

  const { rows } = await pool.query(
    `SELECT id, name, email, role, nickname, avatar_url, password_hash FROM users WHERE email = $1 LIMIT 1`,
    [email],
  );

  const userRow = rows[0] as Record<string, unknown> | undefined;
  const passwordHash = userRow ? String(userRow.password_hash) : DUMMY_PASSWORD_HASH;
  const validPassword = await bcrypt.compare(
    password,
    passwordHash,
  );

  if (!userRow || !validPassword) {
    registerLoginFailure(key, {
      maxAttempts: env.loginMaxAttempts,
      windowMs: env.loginWindowMs,
      lockMs: env.loginLockMs,
    });

    const postFailureRemaining = getLockRemainingMs(key, {
      maxAttempts: env.loginMaxAttempts,
      windowMs: env.loginWindowMs,
      lockMs: env.loginLockMs,
    });
    if (postFailureRemaining > 0) {
      res.setHeader("Retry-After", Math.ceil(postFailureRemaining / 1000).toString());
      return res.status(429).json({
        message: "Muitas tentativas. Aguarde alguns minutos e tente novamente.",
      });
    }

    return res.status(401).json({ message: "Credenciais invalidas" });
  }

  clearLoginFailures(key, {
    maxAttempts: env.loginMaxAttempts,
    windowMs: env.loginWindowMs,
    lockMs: env.loginLockMs,
  });

  const user = mapUser(userRow);
  const token = signAccessToken({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  });

  return res.json({ token, user });
});

authRouter.get("/me", requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.user) return res.status(401).json({ message: "Nao autenticado" });

  const { rows } = await pool.query(
    `SELECT id, name, email, role, nickname, avatar_url FROM users WHERE id = $1 LIMIT 1`,
    [req.user.id],
  );
  if (rows.length === 0) {
    return res.status(404).json({ message: "Usuario nao encontrado" });
  }

  return res.json({ user: mapUser(rows[0] as Record<string, unknown>) });
});
