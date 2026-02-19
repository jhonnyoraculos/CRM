import { Router } from "express";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import { runNotificationDigest } from "../services/notifications.js";

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);
notificationsRouter.use(requireAdmin);

notificationsRouter.post("/email/daily", async (_req, res) => {
  const result = await runNotificationDigest({ source: "manual", force: true });
  return res.json({
    ok: true,
    sentSellerEmails: result.sentSellerEmails,
    sentAdminDigest: result.sentAdminDigest,
    sellerSummaries: result.sellerSummaries,
  });
});
