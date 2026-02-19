import "dotenv/config";

const parsePort = (value: string | undefined, fallback: number) => {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const parsePositiveInt = (value: string | undefined, fallback: number) => {
  if (!value) return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.floor(parsed);
};

const parseBoolean = (value: string | undefined, fallback: boolean) => {
  if (!value) return fallback;
  const normalized = value.trim().toLowerCase();
  if (["1", "true", "yes", "y", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "n", "off"].includes(normalized)) return false;
  return fallback;
};

const parseList = (value: string | undefined) =>
  (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

const required = (name: string, value: string | undefined) => {
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

const jwtSecret = required("JWT_SECRET", process.env.JWT_SECRET);
if (jwtSecret.length < 16) {
  // eslint-disable-next-line no-console
  console.warn("JWT_SECRET muito curto. Use no minimo 16 caracteres.");
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: parsePort(process.env.PORT, 4000),
  databaseUrl: required("DATABASE_URL", process.env.DATABASE_URL),
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "12h",
  jwtIssuer: process.env.JWT_ISSUER ?? "crm-api",
  jwtAudience: process.env.JWT_AUDIENCE ?? "crm-web",
  loginMaxAttempts: parsePositiveInt(process.env.LOGIN_MAX_ATTEMPTS, 5),
  loginWindowMs: parsePositiveInt(process.env.LOGIN_WINDOW_MS, 10 * 60 * 1000),
  loginLockMs: parsePositiveInt(process.env.LOGIN_LOCK_MS, 15 * 60 * 1000),
  corsOrigin:
    process.env.CORS_ORIGIN ??
    "http://localhost:5173,http://localhost:5174,http://localhost:5175,http://localhost:5176",
  smtpHost: process.env.SMTP_HOST,
  smtpPort: parsePort(process.env.SMTP_PORT, 587),
  smtpSecure: parseBoolean(process.env.SMTP_SECURE, false),
  smtpUser: process.env.SMTP_USER,
  smtpPass: process.env.SMTP_PASS,
  smtpFrom: process.env.SMTP_FROM,
  notificationAdminRecipients: parseList(process.env.NOTIFICATION_ADMIN_RECIPIENTS),
  notificationAutoEveryMinutes: parsePositiveInt(process.env.NOTIFICATION_AUTO_EVERY_MINUTES, 0),
  notificationInactiveDays: parsePositiveInt(process.env.NOTIFICATION_INACTIVE_DAYS, 45),
  notificationStalePipelineDays: parsePositiveInt(
    process.env.NOTIFICATION_STALE_PIPELINE_DAYS,
    15,
  ),
  notificationFollowupDelayDays: parsePositiveInt(process.env.NOTIFICATION_FOLLOWUP_DELAY_DAYS, 1),
};
