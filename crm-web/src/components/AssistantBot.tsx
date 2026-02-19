import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import {
  getActivities,
  getCustomers,
  getSales,
  getSellerGoals,
  getSellers,
  type Activity,
  type Customer,
  type Goals,
  type Sale,
  type Seller,
} from "../services/crmStore";
import { formatCurrency, formatDate } from "../utils/formatters";

const STALE_DAYS = 30;
const FOLLOWUP_LATE_DAYS = 1;
const SALE_STALE_DAYS = 15;
const OLD_CUSTOMER_GAP_DAYS = 45;
const MAX_ALERTS = 6;
const REFRESH_MS = 30000;

type StaleCustomer = {
  customer: Customer;
  lastSale?: Sale;
  daysSince?: number;
};

type SellerInsight = {
  sellerId: string;
  name: string;
  email: string;
  monthRevenue: number;
  monthSales: number;
  monthTicket: number;
  totalCustomers: number;
  inactiveCustomers: number;
  inactiveNames: string[];
  lateFollowups: number;
  stalePipeline: number;
  goalRevenue: number;
  goalSales: number;
  revenuePct: number;
  salesPct: number;
  belowGoal: boolean;
};

type AlertBundle = {
  all: string[];
  oldCustomers: string[];
  recurring: string[];
};

const sellerQuickPrompts = [
  "Quais tarefas tenho hoje?",
  "Quais clientes estao sem comprar faz tempo?",
  "Resumo das vendas recentes",
  "Clientes com atividades hoje",
  "Clientes sem recorrencia de compra",
  "Clientes antigos",
  "Alertas inteligentes",
];

const adminQuickPrompts = [
  "Resumo executivo do dia",
  "Ranking de vendedores",
  "Quem esta abaixo da meta?",
  "Clientes inativos por vendedor",
  "Follow-ups atrasados da equipe",
  "Vendas em andamento ha muito tempo",
  "Alertas inteligentes",
];

const initialReply = (isAdmin: boolean) =>
  isAdmin
    ? "Oi! Aqui esta seu painel de gestao. Clique em uma pergunta para gerar uma analise completa da equipe."
    : "Oi! Posso te ajudar com agenda, clientes parados e alertas de venda. Clique em uma pergunta abaixo.";

export function AssistantBot() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const currentMonth = new Date().toISOString().slice(0, 7);
  const todayKey = new Date().toISOString().slice(0, 10);

  const [open, setOpen] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [sellerGoals, setSellerGoals] = useState<Goals[]>([]);
  const [selectedPrompt, setSelectedPrompt] = useState(adminQuickPrompts[0]);
  const [reply, setReply] = useState(initialReply(true));
  const [lastUpdated, setLastUpdated] = useState("");

  useEffect(() => {
    const defaults = isAdmin ? adminQuickPrompts : sellerQuickPrompts;
    setSelectedPrompt(defaults[0]);
    setReply(initialReply(isAdmin));
  }, [isAdmin]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const sellerPromise = isAdmin ? getSellers() : Promise.resolve([] as Seller[]);
      const sellerGoalsPromise = isAdmin
        ? getSellerGoals(currentMonth)
        : Promise.resolve([] as Goals[]);

      const [customerList, salesList, activityList, sellerList, sellerGoalsList] =
        await Promise.all([
          getCustomers(),
          getSales(),
          getActivities(),
          sellerPromise,
          sellerGoalsPromise,
        ]);

      setCustomers(customerList);
      setSales(salesList);
      setActivities(activityList);
      setSellers(sellerList);
      setSellerGoals(sellerGoalsList);
      setLastUpdated(new Date().toISOString());
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Falha ao carregar assistente",
      );
    } finally {
      setLoading(false);
    }
  }, [currentMonth, isAdmin]);

  useEffect(() => {
    void loadData();
    const timer = window.setInterval(() => {
      void loadData();
    }, REFRESH_MS);

    return () => window.clearInterval(timer);
  }, [loadData]);

  const todayActivities = useMemo(
    () => activities.filter((item) => item.date.slice(0, 10) === todayKey),
    [activities, todayKey],
  );

  const staleCustomers = useMemo<StaleCustomer[]>(() => {
    if (customers.length === 0) return [];

    const now = Date.now();
    return customers
      .map((customer) => {
        const customerSales = sales
          .filter((sale) => sale.customerId === customer.id)
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

        const lastSale = customerSales[0];
        const daysSince = lastSale
          ? Math.floor((now - new Date(lastSale.date).getTime()) / 86400000)
          : undefined;

        return { customer, lastSale, daysSince };
      })
      .filter(
        (item) => item.daysSince === undefined || (item.daysSince ?? 0) > STALE_DAYS,
      )
      .sort((a, b) => (b.daysSince ?? 9999) - (a.daysSince ?? 9999));
  }, [customers, sales]);

  const sellerInsights = useMemo<SellerInsight[]>(() => {
    if (!isAdmin || sellers.length === 0) return [];

    const now = Date.now();
    const latestSaleByCustomer = new Map<string, Sale>();

    [...sales]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .forEach((sale) => {
        if (!latestSaleByCustomer.has(sale.customerId)) {
          latestSaleByCustomer.set(sale.customerId, sale);
        }
      });

    const isSameMonth = (date: string) =>
      new Date(date).toISOString().slice(0, 7) === currentMonth;

    return sellers
      .map((seller) => {
        const sellerSales = sales.filter((sale) => sale.sellerId === seller.id);
        const sellerMonthSales = sellerSales.filter((sale) => isSameMonth(sale.date));
        const ownerCustomers = customers.filter(
          (customer) => customer.ownerId === seller.id,
        );

        const inactiveRows = ownerCustomers
          .map((customer) => {
            const lastSale = latestSaleByCustomer.get(customer.id);
            if (!lastSale) {
              return { customer, inactive: true };
            }
            const daysSince = Math.floor(
              (now - new Date(lastSale.date).getTime()) / 86400000,
            );
            return { customer, inactive: daysSince > OLD_CUSTOMER_GAP_DAYS };
          })
          .filter((item) => item.inactive);

        const monthRevenue = sellerMonthSales.reduce((sum, sale) => sum + sale.amount, 0);
        const monthSales = sellerMonthSales.length;

        const lateFollowups = activities.filter(
          (activity) =>
            activity.sellerId === seller.id &&
            activity.type.toLowerCase().includes("follow") &&
            new Date(activity.date).getTime() <
              now - FOLLOWUP_LATE_DAYS * 86400000,
        ).length;

        const stalePipeline = sellerSales.filter(
          (sale) =>
            sale.status === "Em andamento" &&
            new Date(sale.date).getTime() < now - SALE_STALE_DAYS * 86400000,
        ).length;

        const goal = sellerGoals.find((goalItem) => goalItem.sellerId === seller.id);
        const goalRevenue = goal?.revenueTarget ?? 0;
        const goalSales = goal?.salesTarget ?? 0;
        const revenuePct = goalRevenue > 0 ? (monthRevenue / goalRevenue) * 100 : 0;
        const salesPct = goalSales > 0 ? (monthSales / goalSales) * 100 : 0;
        const belowGoal =
          (goalRevenue > 0 && monthRevenue < goalRevenue) ||
          (goalSales > 0 && monthSales < goalSales);

        return {
          sellerId: seller.id,
          name: seller.name,
          email: seller.email,
          monthRevenue,
          monthSales,
          monthTicket: monthSales > 0 ? monthRevenue / monthSales : 0,
          totalCustomers: ownerCustomers.length,
          inactiveCustomers: inactiveRows.length,
          inactiveNames: inactiveRows.slice(0, 2).map((item) => item.customer.name),
          lateFollowups,
          stalePipeline,
          goalRevenue,
          goalSales,
          revenuePct,
          salesPct,
          belowGoal,
        };
      })
      .sort((a, b) => b.monthRevenue - a.monthRevenue || b.monthSales - a.monthSales);
  }, [activities, currentMonth, customers, isAdmin, sales, sellerGoals, sellers]);

  const alerts = useMemo<AlertBundle>(() => {
    const now = Date.now();

    if (isAdmin) {
      const lines: string[] = [];

      if (sellerInsights[0]) {
        lines.push(
          `${sellerInsights[0].name} lidera com ${formatCurrency(sellerInsights[0].monthRevenue)} no mes.`,
        );
      }

      const belowGoalCount = sellerInsights.filter((item) => item.belowGoal).length;
      if (belowGoalCount > 0) {
        lines.push(`${belowGoalCount} vendedor(es) estao abaixo da meta mensal.`);
      }

      const lateTotal = sellerInsights.reduce((sum, item) => sum + item.lateFollowups, 0);
      if (lateTotal > 0) {
        lines.push(`Equipe tem ${lateTotal} follow-up(s) atrasado(s).`);
      }

      const pipelineTotal = sellerInsights.reduce((sum, item) => sum + item.stalePipeline, 0);
      if (pipelineTotal > 0) {
        lines.push(
          `${pipelineTotal} venda(s) em andamento estao acima de ${SALE_STALE_DAYS} dias.`,
        );
      }

      sellerInsights
        .filter((item) => item.inactiveCustomers > 0)
        .slice(0, 3)
        .forEach((item) => {
          lines.push(
            `${item.name}: ${item.inactiveCustomers} cliente(s) inativo(s) acima de ${OLD_CUSTOMER_GAP_DAYS} dias.`,
          );
        });

      return { all: lines, oldCustomers: [], recurring: [] };
    }

    const base: string[] = [];
    const recurring: string[] = [];
    const oldCustomers: string[] = [];

    staleCustomers.forEach((item) => {
      if ((item.daysSince ?? 0) >= STALE_DAYS) {
        base.push(`Cliente ${item.customer.name} esta ha ${item.daysSince} dias sem comprar.`);
      }
    });

    const followupsLate = activities.filter(
      (activity) =>
        activity.type.toLowerCase().includes("follow") &&
        new Date(activity.date).getTime() < now - FOLLOWUP_LATE_DAYS * 86400000,
    );

    if (followupsLate.length > 0) {
      base.push(`Voce tem ${followupsLate.length} follow-up(s) atrasado(s).`);
    }

    const salesStale = sales.filter(
      (sale) =>
        sale.status === "Em andamento" &&
        new Date(sale.date).getTime() < now - SALE_STALE_DAYS * 86400000,
    );

    salesStale.forEach((sale) => {
      base.push(
        `Venda em andamento com ${getCustomerName(customers, sale.customerId)} ha mais de ${SALE_STALE_DAYS} dias.`,
      );
    });

    const byCustomer: Record<string, Sale[]> = {};
    sales.forEach((sale) => {
      if (!byCustomer[sale.customerId]) byCustomer[sale.customerId] = [];
      byCustomer[sale.customerId].push(sale);
    });

    Object.entries(byCustomer).forEach(([customerId, customerSales]) => {
      const sortedAsc = [...customerSales].sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
      );
      const sortedDesc = [...customerSales].sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
      );

      const firstSale = sortedAsc[0];
      const lastSale = sortedDesc[0];
      const daysSinceLast = (now - new Date(lastSale.date).getTime()) / 86400000;

      if (daysSinceLast >= OLD_CUSTOMER_GAP_DAYS) {
        oldCustomers.push(
          `${getCustomerName(customers, customerId)} e cliente antigo. Primeira compra em ${formatDate(
            firstSale.date,
          )}, ultima em ${formatDate(lastSale.date)} (${Math.floor(daysSinceLast)} dias).`,
        );
      }
    });

    Object.entries(byCustomer).forEach(([customerId, customerSales]) => {
      if (customerSales.length < 2) return;

      const sorted = [...customerSales].sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
      );

      const gaps: number[] = [];
      for (let i = 1; i < sorted.length; i += 1) {
        const gap =
          (new Date(sorted[i].date).getTime() - new Date(sorted[i - 1].date).getTime()) /
          86400000;
        gaps.push(Math.max(gap, 1));
      }

      const avgGap = gaps.reduce((sum, value) => sum + value, 0) / (gaps.length || 1);
      const lastGap =
        (now - new Date(sorted[sorted.length - 1].date).getTime()) / 86400000;

      if (lastGap > avgGap * 1.5 && lastGap > 15) {
        const allItems = sorted.flatMap((sale) => sale.items ?? []);
        const freq: Record<string, number> = {};
        allItems.forEach((item) => {
          freq[item] = (freq[item] ?? 0) + 1;
        });

        const topItems = Object.entries(freq)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([name, count]) => `${name} (${count}x)`);

        const lastItems = sorted[sorted.length - 1].items ?? [];
        const missingTop = topItems
          .map((value) => value.split(" (")[0])
          .filter((item) => !lastItems.includes(item));

        recurring.push(
          `${getCustomerName(customers, customerId)} costumava comprar a cada ${avgGap.toFixed(
            0,
          )} dias e esta ha ${Math.floor(lastGap)} dias sem pedido. Itens mais frequentes: ${
            topItems.length > 0 ? topItems.join(", ") : "sem historico de itens"
          }. ${
            missingTop.length > 0
              ? `Na ultima venda nao entrou: ${missingTop.join(", ")}.`
              : ""
          }`,
        );
      }
    });

    return {
      all: [...base, ...oldCustomers, ...recurring],
      oldCustomers,
      recurring,
    };
  }, [activities, customers, isAdmin, sales, sellerInsights, staleCustomers]);

  const adminSummary = useMemo(() => {
    if (!isAdmin) return null;

    const teamRevenue = sellerInsights.reduce((sum, item) => sum + item.monthRevenue, 0);
    const teamSales = sellerInsights.reduce((sum, item) => sum + item.monthSales, 0);
    const inactiveTotal = sellerInsights.reduce(
      (sum, item) => sum + item.inactiveCustomers,
      0,
    );
    const belowGoalTotal = sellerInsights.filter((item) => item.belowGoal).length;
    const lateFollowupsTotal = sellerInsights.reduce(
      (sum, item) => sum + item.lateFollowups,
      0,
    );
    const stalePipelineTotal = sellerInsights.reduce(
      (sum, item) => sum + item.stalePipeline,
      0,
    );

    return {
      teamRevenue,
      teamSales,
      inactiveTotal,
      belowGoalTotal,
      lateFollowupsTotal,
      stalePipelineTotal,
    };
  }, [isAdmin, sellerInsights]);

  const buildSellerAnswer = (question: string) => {
    const q = question.toLowerCase();

    if (q.includes("tarefa") || q.includes("hoje") || q.includes("agenda")) {
      if (todayActivities.length === 0) {
        return "Hoje nao ha atividades agendadas. Bom momento para prospectar e falar com clientes parados.";
      }

      return [
        `Hoje voce tem ${todayActivities.length} atividade(s):`,
        ...todayActivities.map(
          (item) =>
            `${item.type} com ${getCustomerName(customers, item.customerId)}${
              item.notes ? ` - ${item.notes}` : ""
            } (${formatDate(item.date)})`,
        ),
      ].join("\n");
    }

    if (q.includes("sem comprar") || q.includes("tempo") || q.includes("parado")) {
      if (staleCustomers.length === 0) {
        return "Nenhum cliente esta parado acima de 30 dias.";
      }

      return [
        "Clientes parados:",
        ...staleCustomers.map((item) =>
          item.lastSale
            ? `${item.customer.name}: ${item.daysSince} dias sem comprar (ultima venda ${formatDate(
                item.lastSale.date,
              )} - ${formatCurrency(item.lastSale.amount)})`
            : `${item.customer.name}: ainda sem vendas registradas.`,
        ),
      ].join("\n");
    }

    if (q.includes("resumo") || q.includes("venda")) {
      const totalSales = sales.length;
      const totalValue = sales.reduce((sum, sale) => sum + sale.amount, 0);
      const avgTicket = totalSales > 0 ? totalValue / totalSales : 0;
      const last = [...sales]
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        .slice(0, 3);

      return [
        `Resumo: ${totalSales} vendas, total ${formatCurrency(totalValue)}, ticket medio ${formatCurrency(avgTicket)}.`,
        ...last.map(
          (sale) =>
            `${getCustomerName(customers, sale.customerId)} - ${formatCurrency(sale.amount)} (${sale.status}) em ${formatDate(
              sale.date,
            )}`,
        ),
      ].join("\n");
    }

    if (q.includes("atividade")) {
      if (todayActivities.length === 0) {
        return "Nenhum cliente com atividade para hoje.";
      }
      return [
        "Clientes com atividades hoje:",
        ...todayActivities.map(
          (item) => `${getCustomerName(customers, item.customerId)} - ${item.type}`,
        ),
      ].join("\n");
    }

    if (q.includes("recorrencia") || q.includes("produto")) {
      if (alerts.recurring.length === 0) {
        return "Nao encontrei clientes fora do padrao de recorrencia neste momento.";
      }
      return ["Recorrencia de compra:", ...alerts.recurring.map((line) => `- ${line}`)].join(
        "\n",
      );
    }

    if (q.includes("antigo")) {
      if (alerts.oldCustomers.length === 0) {
        return "Nao ha clientes antigos com mais de 45 dias sem compra agora.";
      }
      return [
        "Clientes antigos para reativar:",
        ...alerts.oldCustomers.map((line) => `- ${line}`),
      ].join("\n");
    }

    if (q.includes("alerta")) {
      if (alerts.all.length === 0) {
        return "Nenhum alerta detectado agora.";
      }
      return ["Alertas inteligentes:", ...alerts.all.map((line) => `- ${line}`)].join("\n");
    }

    return "Posso ajudar com tarefas de hoje, clientes parados, recorrencia e alertas inteligentes.";
  };

  const buildAdminAnswer = (question: string) => {
    const q = question.toLowerCase();
    const topSeller = sellerInsights[0];
    const bottomSeller =
      sellerInsights.length > 0
        ? [...sellerInsights].sort(
            (a, b) => a.monthRevenue - b.monthRevenue || a.monthSales - b.monthSales,
          )[0]
        : undefined;

    if (q.includes("resumo")) {
      if (!adminSummary) return "Sem dados da equipe no momento.";

      return [
        `Resumo executivo (${currentMonth}):`,
        `Equipe faturou ${formatCurrency(adminSummary.teamRevenue)} em ${adminSummary.teamSales} venda(s).`,
        topSeller
          ? `${topSeller.name} lidera com ${formatCurrency(topSeller.monthRevenue)}.`
          : "Lideranca ainda sem dados.",
        bottomSeller
          ? `${bottomSeller.name} esta no menor resultado com ${formatCurrency(bottomSeller.monthRevenue)}.`
          : "Nao ha menor resultado para comparar.",
        `${adminSummary.belowGoalTotal} vendedor(es) abaixo da meta e ${adminSummary.inactiveTotal} cliente(s) inativo(s).`,
      ].join("\n");
    }

    if (q.includes("ranking")) {
      if (sellerInsights.length === 0) return "Ainda nao ha dados para ranking.";
      return [
        "Ranking de vendedores no mes:",
        ...sellerInsights.map(
          (item, index) =>
            `${index + 1}. ${item.name} - ${formatCurrency(item.monthRevenue)} | ${item.monthSales} venda(s) | ticket ${formatCurrency(item.monthTicket)}.`,
        ),
      ].join("\n");
    }

    if (q.includes("meta")) {
      const belowTarget = sellerInsights
        .filter((item) => item.belowGoal)
        .map((item) => {
          const missingRevenue = Math.max(item.goalRevenue - item.monthRevenue, 0);
          const missingSales = Math.max(item.goalSales - item.monthSales, 0);

          return `${item.name}: ${item.revenuePct.toFixed(0)}% da meta de faturamento e ${item.salesPct.toFixed(0)}% da meta de vendas. Falta ${formatCurrency(missingRevenue)} e ${missingSales} venda(s).`;
        });

      if (belowTarget.length === 0) {
        return "Todos os vendedores estao em linha com as metas deste mes.";
      }

      return ["Vendedores abaixo da meta:", ...belowTarget.map((line) => `- ${line}`)].join(
        "\n",
      );
    }

    if (q.includes("inativo")) {
      const lines = sellerInsights
        .filter((item) => item.inactiveCustomers > 0)
        .map((item) => {
          const examples =
            item.inactiveNames.length > 0
              ? ` Exemplos: ${item.inactiveNames.join(", ")}.`
              : "";
          return `${item.name}: ${item.inactiveCustomers} inativo(s) em ${item.totalCustomers} cliente(s).${examples}`;
        });

      if (lines.length === 0) {
        return "Nao ha clientes inativos acima de 45 dias na equipe.";
      }

      return ["Clientes inativos por vendedor:", ...lines.map((line) => `- ${line}`)].join(
        "\n",
      );
    }

    if (q.includes("follow")) {
      const lines = sellerInsights
        .filter((item) => item.lateFollowups > 0)
        .map((item) => `${item.name}: ${item.lateFollowups} follow-up(s) atrasado(s).`);

      if (lines.length === 0) {
        return "Nao ha follow-ups atrasados na equipe.";
      }

      return ["Follow-ups atrasados da equipe:", ...lines.map((line) => `- ${line}`)].join(
        "\n",
      );
    }

    if (q.includes("andamento") || q.includes("muito tempo")) {
      const lines = sellerInsights
        .filter((item) => item.stalePipeline > 0)
        .map(
          (item) =>
            `${item.name}: ${item.stalePipeline} venda(s) em andamento acima de ${SALE_STALE_DAYS} dias.`,
        );

      if (lines.length === 0) {
        return "Nao ha vendas em andamento estagnadas na equipe.";
      }

      return [
        "Vendas em andamento com risco de atraso:",
        ...lines.map((line) => `- ${line}`),
      ].join("\n");
    }

    if (q.includes("alerta")) {
      if (alerts.all.length === 0) {
        return "Nenhum alerta de gestao detectado agora.";
      }
      return ["Alertas inteligentes (gestao):", ...alerts.all.map((line) => `- ${line}`)].join(
        "\n",
      );
    }

    return "Posso responder sobre ranking, metas, inativos, follow-ups atrasados e riscos no pipeline.";
  };

  const ask = (prompt: string) => {
    setSelectedPrompt(prompt);
    setReply(isAdmin ? buildAdminAnswer(prompt) : buildSellerAnswer(prompt));
  };

  const visibleAlerts = alerts.all.slice(0, MAX_ALERTS);
  const extraAlerts = Math.max(alerts.all.length - MAX_ALERTS, 0);
  const quickPrompts = isAdmin ? adminQuickPrompts : sellerQuickPrompts;
  const compactAlerts = isAdmin ? visibleAlerts.slice(0, 2) : visibleAlerts;
  const compactExtra = isAdmin
    ? Math.max(alerts.all.length - compactAlerts.length, 0)
    : extraAlerts;

  return (
    <div className="fixed bottom-4 right-4 z-40 w-[360px] max-w-[94vw]">
      <div className="bg-white border border-slate-200 shadow-xl rounded-xl overflow-hidden">
        <div className="px-3 py-2 bg-slate-900 text-white flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] uppercase tracking-[0.2em] text-indigo-300">
              {isAdmin ? "Assistente admin" : "Assistente"}
            </div>
            <div className="text-sm font-semibold">
              {isAdmin ? "Painel completo de gestao" : "Alertas e agenda"}
            </div>
            <div className="text-[11px] text-indigo-200">
              {isAdmin ? "Monitoramento da equipe em tempo real" : "Resumo rapido por clique"}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => void loadData()}
              className="text-[11px] font-semibold bg-white/15 hover:bg-white/25 px-2 py-1 rounded-md"
            >
              Atualizar
            </button>
            <button
              onClick={() => setOpen((prev) => !prev)}
              className="text-[11px] font-semibold bg-white/15 hover:bg-white/25 px-2 py-1 rounded-md"
            >
              {open ? "Ocultar" : "Mostrar"}
            </button>
          </div>
        </div>

        {open && (
          <div className="p-3 space-y-3 text-sm text-slate-800 max-h-[62vh] overflow-y-auto pr-1">
            {loading && <div className="text-slate-600">Atualizando dados da assistente...</div>}

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </div>
            )}

            {lastUpdated && (
              <div className="text-[11px] text-slate-500">Ultima atualizacao: {formatDate(lastUpdated)}</div>
            )}

            {isAdmin && adminSummary && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                Equipe: {adminSummary.belowGoalTotal} abaixo da meta, {adminSummary.inactiveTotal} inativos e {adminSummary.lateFollowupsTotal} follow-up(s) atrasados.
              </div>
            )}

            {!isAdmin && todayActivities.length > 0 && (
              <div className="border border-amber-200 bg-amber-50 rounded-lg p-3 shadow-sm">
                <div className="text-amber-900 font-semibold mb-1 text-sm">Hoje ({formatDate(todayKey)})</div>
                <ul className="space-y-1 text-amber-900 leading-snug">
                  {todayActivities.map((item) => (
                    <li key={item.id}>
                      <span className="font-semibold">{item.type}</span> - {getCustomerName(customers, item.customerId)}
                      {item.notes ? ` - ${item.notes}` : ""}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {!isAdmin && staleCustomers.length > 0 && (
              <div className="border border-red-200 bg-red-50 rounded-lg p-3 shadow-sm">
                <div className="text-red-900 font-semibold mb-1 text-sm">Clientes sem compra ha muito tempo</div>
                <ul className="space-y-1 text-red-900 leading-snug">
                  {staleCustomers.slice(0, 4).map((item) => (
                    <li key={item.customer.id}>
                      <span className="font-semibold">{item.customer.name}</span> -{" "}
                      {item.lastSale
                        ? `ultima venda em ${formatDate(item.lastSale.date)} (${item.daysSince} dias)`
                        : "nenhuma venda registrada"}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {compactAlerts.length > 0 && (
              <div className="border border-brand-navy/30 bg-brand-navy/5 rounded-xl p-3 space-y-2">
                <div className="text-sm font-semibold text-brand-navy">
                  {isAdmin ? "Alertas de gestao" : "Alertas inteligentes"}
                </div>
                <ul className="space-y-1 text-sm text-brand-navy">
                  {compactAlerts.map((alert, idx) => (
                    <li key={idx}>- {alert}</li>
                  ))}
                  {compactExtra > 0 && (
                    <li className="text-xs text-brand-navy/70">+ {compactExtra} outros alertas</li>
                  )}
                </ul>
              </div>
            )}

            <div className="space-y-2">
              <div className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">Perguntas rapidas</div>
              <div className="flex flex-wrap gap-2">
                {quickPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    onClick={() => ask(prompt)}
                    className={`text-xs px-3 py-1.5 rounded-full border shadow-sm transition ${
                      selectedPrompt === prompt
                        ? "bg-brand-navy text-white border-brand-navy"
                        : "bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border-indigo-100"
                    }`}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
              <div className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">Resposta da assistente</div>
              <div className="text-sm font-semibold text-slate-900">{selectedPrompt}</div>
              <div className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{reply}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function getCustomerName(customers: Customer[], id: string) {
  return customers.find((customer) => customer.id === id)?.name ?? "Cliente";
}
