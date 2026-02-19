import nodemailer from "nodemailer";
import type { SendMailOptions } from "nodemailer";
import { env } from "../config/env.js";

const hasSmtpConfig = Boolean(env.smtpHost && env.smtpUser && env.smtpPass && env.smtpFrom);

const transporter = hasSmtpConfig
  ? nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpSecure,
      auth: {
        user: env.smtpUser,
        pass: env.smtpPass,
      },
    })
  : null;

export const isMailerConfigured = () => Boolean(transporter);

export const sendMail = async (options: Omit<SendMailOptions, "from">) => {
  if (!transporter || !env.smtpFrom) {
    throw new Error("SMTP nao configurado");
  }

  return transporter.sendMail({
    from: env.smtpFrom,
    ...options,
  });
};
