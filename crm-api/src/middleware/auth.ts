import type { NextFunction, Request, Response } from "express";
import jwt, { type SignOptions } from "jsonwebtoken";
import { env } from "../config/env.js";
import type { Role } from "../types.js";

type TokenPayload = {
  sub: string;
  name: string;
  email: string;
  role: Role;
};

export type AuthenticatedRequest = Request & {
  user?: {
    id: string;
    name: string;
    email: string;
    role: Role;
  };
};

export const signAccessToken = (payload: {
  id: string;
  name: string;
  email: string;
  role: Role;
}) => {
  const signOptions: SignOptions = {
    expiresIn: env.jwtExpiresIn as SignOptions["expiresIn"],
    issuer: env.jwtIssuer,
    audience: env.jwtAudience,
    algorithm: "HS256",
  };

  return jwt.sign(
    {
      sub: payload.id,
      name: payload.name,
      email: payload.email,
      role: payload.role,
    },
    env.jwtSecret,
    signOptions,
  );
};

export const requireAuth = (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) => {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;
  if (!token) {
    return res.status(401).json({ message: "Token ausente" });
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret, {
      algorithms: ["HS256"],
      issuer: env.jwtIssuer,
      audience: env.jwtAudience,
    }) as TokenPayload;
    req.user = {
      id: payload.sub,
      name: payload.name,
      email: payload.email,
      role: payload.role,
    };
    next();
  } catch {
    return res.status(401).json({ message: "Token invalido" });
  }
};

export const requireAdmin = (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) => {
  if (!req.user) {
    return res.status(401).json({ message: "Nao autenticado" });
  }
  if (req.user.role !== "admin") {
    return res.status(403).json({ message: "Acesso negado" });
  }
  return next();
};
