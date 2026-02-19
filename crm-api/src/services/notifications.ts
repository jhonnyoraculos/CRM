import { pool } from "../db/pool.js";
import { env } from "../config/env.js";
import { isMailerConfigured, sendMail } from "../utils/mailer.js";

type SellerRow = {
  id: string;
  name: string;
  email: string;
};

type CustomerRow = {
  id: string;
  name: string;
  owner_id?: string;
};

type SaleRow = {
  id: string;
  customer_id: string;
  seller_id?: string;
  amount: number;
  status: string;
  date: string;
};

type ActivityRow = {
  id: string;
  customer_id: string;
  seller_id?: string;
  type: string;
  date: string;
  notes?: string;
};

type NotificationRunResult = {
  sentSellerEmails: number;
  sentAdminDigest: boolean;
  sellerSummaries: Array<{
    sellerId: string;
    sellerName: string;
    to: string;
    inactiveCustomers: number;
    overdueFollowups: number;
    stalePipeline: number;
    tasksToday: number;
  }>;
};

let lastAutoRunKey = "";

export const runNotificationDigest = async (options?: {
  source?: "manual" | "auto";
  force?: boolean;
}): Promise<NotificationRunResult> => {
  if (!isMailerConfigured()) {
    throw new Error(
      "SMTP nao configurado. Preencha SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS e SMTP_FROM.",
    );
  }

  const source = options?.source ?? "manual";
  const force = options?.force ?? false;
  const todayKey = new Date().toISOString().slice(0, 10);
  if (source === "auto" && !force && lastAutoRunKey === todayKey) {
    return {
      sentSellerEmails: 0,
      sentAdminDigest: false,
      sellerSummaries: [],
    };
  }

  const [sellerRows, customerRows, salesRows, activityRows, adminRows] = await Promise.all([
    pool.query(`SELECT id, name, email FROM users WHERE role = 'seller' ORDER BY name ASC`),
    pool.query(`SELECT id, name, owner_id FROM customers`),
    pool.query(`SELECT id, customer_id, seller_id, amount, status, date FROM sales`),
    pool.query(`SELECT id, customer_id, seller_id, type, date, notes FROM activities`),
    pool.query(`SELECT email FROM users WHERE role = 'admin'`),
  ]);

  const sellers = sellerRows.rows as SellerRow[];
  const customers = customerRows.rows as CustomerRow[];
  const sales = salesRows.rows as SaleRow[];
  const activities = activityRows.rows as ActivityRow[];
  const adminEmails = [
    ...new Set([
      ...adminRows.rows
        .map((row) => (row as Record<string, unknown>).email)
        .filter((value): value is string => typeof value === "string" && value.includes("@")),
      ...env.notificationAdminRecipients,
    ]),
  ];

  const now = Date.now();
  const todayIsoDate = new Date().toISOString().slice(0, 10);
  const sellerSummaries: NotificationRunResult["sellerSummaries"] = [];

  for (const seller of sellers) {
    const sellerCustomers = customers.filter((customer) => customer.owner_id === seller.id);
    const sellerSales = sales
      .filter((sale) => sale.seller_id === seller.id)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    const latestSaleByCustomer = new Map<string, SaleRow>();
    for (const sale of sellerSales) {
      if (!latestSaleByCustomer.has(sale.customer_id)) {
        latestSaleByCustomer.set(sale.customer_id, sale);
      }
    }

    const inactiveCustomers = sellerCustomers
      .map((customer) => {
        const latestSale = latestSaleByCustomer.get(customer.id);
        const daysWithoutBuy = latestSale
          ? Math.floor((now - new Date(latestSale.date).getTime()) / 86400000)
          : Number.POSITIVE_INFINITY;
        return {
          customer,
          latestSale,
          daysWithoutBuy,
          inactive: daysWithoutBuy >= env.notificationInactiveDays,
        };
      })
      .filter((row) => row.inactive)
      .sort((a, b) => b.daysWithoutBuy - a.daysWithoutBuy);

    const overdueFollowups = activities.filter((activity) => {
      if (activity.seller_id !== seller.id) return false;
      const isFollowup = activity.type.toLowerCase().includes("follow");
      if (!isFollowup) return false;
      const daysDelayed = Math.floor((now - new Date(activity.date).getTime()) / 86400000);
      return daysDelayed >= env.notificationFollowupDelayDays;
    });

    const stalePipeline = sellerSales.filter((sale) => {
      if (sale.status !== "Em andamento") return false;
      const daysInPipeline = Math.floor((now - new Date(sale.date).getTime()) / 86400000);
      return daysInPipeline >= env.notificationStalePipelineDays;
    });

    const tasksToday = activities.filter(
      (activity) => activity.seller_id === seller.id && activity.date.slice(0, 10) === todayIsoDate,
    );

    const lines: string[] = [];
    lines.push(`Ola ${seller.name},`);
    lines.push("");
    lines.push(`Resumo automatico do CRM (${todayIsoDate}):`);
    lines.push(`- Clientes inativos (>= ${env.notificationInactiveDays} dias): ${inactiveCustomers.length}`);
    lines.push(`- Follow-ups atrasados: ${overdueFollowups.length}`);
    lines.push(
      `- Vendas em andamento acima de ${env.notificationStalePipelineDays} dias: ${stalePipeline.length}`,
    );
    lines.push(`- Atividades para hoje: ${tasksToday.length}`);
    lines.push("");

    if (inactiveCustomers.length > 0) {
      lines.push("Clientes que precisam de reativacao:");
      inactiveCustomers.slice(0, 5).forEach((row) => {
        const label =
          row.daysWithoutBuy === Number.POSITIVE_INFINITY
            ? "sem nenhuma venda registrada"
            : `${row.daysWithoutBuy} dias sem compra`;
        lines.push(`- ${row.customer.name}: ${label}`);
      });
      lines.push("");
    }

    if (stalePipeline.length > 0) {
      lines.push("Vendas em andamento paradas:");
      stalePipeline.slice(0, 5).forEach((sale) => {
        const customerName = customers.find((customer) => customer.id === sale.customer_id)?.name ?? "Cliente";
        lines.push(`- ${customerName}: R$ ${Number(sale.amount).toFixed(2)} (iniciada em ${sale.date.slice(0, 10)})`);
      });
      lines.push("");
    }

    if (tasksToday.length > 0) {
      lines.push("Agenda de hoje:");
      tasksToday.forEach((activity) => {
        const customerName = customers.find((customer) => customer.id === activity.customer_id)?.name ?? "Cliente";
        lines.push(`- ${activity.type} com ${customerName}${activity.notes ? `: ${activity.notes}` : ""}`);
      });
      lines.push("");
    }

    lines.push("Mensagem automatica do CRM JR Comercial.");

    await sendMail({
      to: seller.email,
      subject: `[CRM JR] Alertas comerciais - ${todayIsoDate}`,
      text: lines.join("\n"),
    });

    sellerSummaries.push({
      sellerId: seller.id,
      sellerName: seller.name,
      to: seller.email,
      inactiveCustomers: inactiveCustomers.length,
      overdueFollowups: overdueFollowups.length,
      stalePipeline: stalePipeline.length,
      tasksToday: tasksToday.length,
    });
  }

  let sentAdminDigest = false;
  if (adminEmails.length > 0) {
    const digestLines = [
      `Resumo da equipe (${todayIsoDate})`,
      "",
      ...sellerSummaries.map(
        (item) =>
          `- ${item.sellerName}: inativos=${item.inactiveCustomers}, follow-ups atrasados=${item.overdueFollowups}, pipeline parado=${item.stalePipeline}, tarefas hoje=${item.tasksToday}`,
      ),
      "",
      "Mensagem automatica do CRM JR Comercial.",
    ];

    await sendMail({
      to: adminEmails.join(", "),
      subject: `[CRM JR] Digest de alertas da equipe - ${todayIsoDate}`,
      text: digestLines.join("\n"),
    });
    sentAdminDigest = true;
  }

  if (source === "auto") {
    lastAutoRunKey = todayKey;
  }

  return {
    sentSellerEmails: sellerSummaries.length,
    sentAdminDigest,
    sellerSummaries,
  };
};
