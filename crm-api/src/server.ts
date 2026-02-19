import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env.js";
import { authRouter } from "./routes/auth.js";
import { customersRouter } from "./routes/customers.js";
import { salesRouter } from "./routes/sales.js";
import { activitiesRouter } from "./routes/activities.js";
import { goalsRouter } from "./routes/goals.js";
import { adminRouter } from "./routes/admin.js";
import { usersRouter } from "./routes/users.js";
import { pipelineRouter } from "./routes/pipeline.js";
import { proposalsRouter } from "./routes/proposals.js";
import { notificationsRouter } from "./routes/notifications.js";
import { pool } from "./db/pool.js";
import { ensureSchema } from "./db/schema.js";
import { seedDatabase } from "./db/seed.js";
import { runNotificationDigest } from "./services/notifications.js";

const app = express();
app.set("trust proxy", 1);
const allowedOrigins = env.corsOrigin
  .split(",")
  .map((item) => item.trim())
  .filter(Boolean);
const allowAnyOriginInDev = env.nodeEnv !== "production";

app.use(
  cors({
    origin: (origin, callback) => {
      if (
        allowAnyOriginInDev ||
        !origin ||
        allowedOrigins.includes("*") ||
        allowedOrigins.includes(origin)
      ) {
        callback(null, true);
        return;
      }
      callback(new Error("Not allowed by CORS"));
    },
    credentials: false,
  }),
);
app.use(helmet());
app.use(express.json({ limit: "6mb" }));
app.use(morgan(env.nodeEnv === "production" ? "combined" : "dev"));

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "crm-api", timestamp: new Date().toISOString() });
});

app.use("/api/auth", authRouter);
app.use("/api/customers", customersRouter);
app.use("/api/sales", salesRouter);
app.use("/api/activities", activitiesRouter);
app.use("/api/goals", goalsRouter);
app.use("/api/admin", adminRouter);
app.use("/api/users", usersRouter);
app.use("/api/pipeline", pipelineRouter);
app.use("/api/proposals", proposalsRouter);
app.use("/api/notifications", notificationsRouter);

app.use((_req, res) => {
  res.status(404).json({ message: "Rota nao encontrada" });
});

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  // Keep the response generic in production to avoid leaking internals.
  console.error(error);
  res.status(500).json({ message: "Erro interno no servidor" });
});

const start = async () => {
  await ensureSchema(pool);
  const usersCountResult = await pool.query("SELECT COUNT(*)::int AS total FROM users");
  const usersCount = Number(
    (usersCountResult.rows[0] as { total?: number | string } | undefined)?.total ?? 0,
  );

  if (usersCount === 0) {
    await seedDatabase(pool, { reset: false });
    console.log("Seed inicial aplicado.");
  }

  app.listen(env.port, () => {
    console.log(`CRM API online na porta ${env.port}`);
  });

  if (env.notificationAutoEveryMinutes > 0) {
    const intervalMs = env.notificationAutoEveryMinutes * 60 * 1000;
    setInterval(() => {
      runNotificationDigest({ source: "auto" }).catch((error) => {
        console.error("Falha no envio automatico de notificacoes:", error);
      });
    }, intervalMs);
    console.log(
      `Notificacoes automaticas habilitadas a cada ${env.notificationAutoEveryMinutes} minuto(s).`,
    );
  }
};

start().catch((error) => {
  console.error("Falha ao iniciar API:", error);
  process.exit(1);
});
