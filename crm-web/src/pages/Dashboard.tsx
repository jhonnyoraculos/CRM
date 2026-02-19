import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  getActivities,
  getCustomers,
  getGoals,
  getSales,
  getSellerGoals,
  getSellers,
  sendDailyEmailNotifications,
  type Activity,
  type Customer,
  type Goals,
  type Sale,
  type SaleStatus,
  type Seller,
} from "../services/crmStore";
import { formatCurrency, formatDate } from "../utils/formatters";

const filterOptions = [
  { value: "today", label: "Hoje" },
  { value: "7", label: "Ultimos 7 dias" },
  { value: "30", label: "Ultimos 30 dias" },
  { value: "month", label: "Mes atual" },
  { value: "year", label: "Ano atual" },
  { value: "custom", label: "Personalizado" },
];

const INACTIVE_DAYS = 45;

const emptyGoals: Goals = {
  month: "",
  revenueTarget: 0,
  salesTarget: 0,
  customersTarget: 0,
  visitsTarget: 0,
};

type SellerStat = {
  sellerId: string;
  sellerName: string;
  sellerEmail: string;
  totalValue: number;
  salesCount: number;
  averageTicket: number;
  ownedCustomers: number;
  activeCustomers: number;
  inactiveCustomers: number;
};

export function Dashboard() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [goals, setGoalsState] = useState<Goals>(emptyGoals);
  const [sellerGoals, setSellerGoals] = useState<Goals[]>([]);
  const [filter, setFilter] = useState("month");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sendingEmails, setSendingEmails] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState("");

  const currentMonth = new Date().toISOString().slice(0, 7);

  const handleSendEmails = async () => {
    setSendingEmails(true);
    setEmailFeedback("");
    try {
      const result = await sendDailyEmailNotifications();
      setEmailFeedback(
        `Alertas enviados: ${result.sentSellerEmails} vendedor(es)${
          result.sentAdminDigest ? " + digest admin" : ""
        }.`,
      );
    } catch (requestError) {
      setEmailFeedback(
        requestError instanceof Error
          ? requestError.message
          : "Falha ao enviar alertas por e-mail",
      );
    } finally {
      setSendingEmails(false);
    }
  };

  useEffect(() => {
    const loadData = async () => {
      setError("");
      setLoading(true);
      try {
        const sellerPromise = isAdmin ? getSellers() : Promise.resolve([] as Seller[]);
        const goalsPromise = user
          ? getGoals(currentMonth, isAdmin ? undefined : user.id)
          : Promise.resolve(emptyGoals);
        const sellerGoalsPromise = isAdmin
          ? getSellerGoals(currentMonth)
          : Promise.resolve([] as Goals[]);
        const [
          customerList,
          salesList,
          activitiesList,
          currentGoals,
          sellerList,
          sellerGoalsList,
        ] = await Promise.all([
          getCustomers(),
          getSales(),
          getActivities(),
          goalsPromise,
          sellerPromise,
          sellerGoalsPromise,
        ]);

        setCustomers(customerList);
        setSales(salesList);
        setActivities(activitiesList);
        setGoalsState(currentGoals);
        setSellers(sellerList);
        setSellerGoals(sellerGoalsList);
      } catch (requestError) {
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Falha ao carregar dashboard",
        );
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [currentMonth, isAdmin, user]);

  const getCustomerName = (id: string) =>
    customers.find((customer) => customer.id === id)?.name ?? "Cliente";

  const range = getRange(filter, startDate, endDate);

  const filteredSales = sales.filter((sale) =>
    isWithinRange(new Date(sale.date), range.start, range.end),
  );
  const filteredActivities = activities.filter((activity) =>
    isWithinRange(new Date(activity.date), range.start, range.end),
  );

  const totalSales = filteredSales.length;
  const totalValue = filteredSales.reduce((sum, sale) => sum + sale.amount, 0);
  const avgTicket = totalSales > 0 ? totalValue / totalSales : 0;
  const lostSales = filteredSales.filter((sale) => sale.status === "Perdida");
  const lostSalesCount = lostSales.length;
  const lostSalesValue = lostSales.reduce((sum, sale) => sum + sale.amount, 0);

  const salesByStatus = useMemo(() => {
    const bucket: Record<SaleStatus, { count: number; value: number }> = {
      "Em andamento": { count: 0, value: 0 },
      Fechada: { count: 0, value: 0 },
      Perdida: { count: 0, value: 0 },
    };
    filteredSales.forEach((sale) => {
      bucket[sale.status].count += 1;
      bucket[sale.status].value += sale.amount;
    });
    return bucket;
  }, [filteredSales]);

  const salesByDay = useMemo(() => {
    const bucket: Record<string, number> = {};
    filteredSales.forEach((sale) => {
      const key = new Date(sale.date).toISOString().slice(0, 10);
      bucket[key] = (bucket[key] ?? 0) + sale.amount;
    });
    return Object.entries(bucket)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, value]) => ({
        date,
        value,
        label: new Date(date).toLocaleDateString("pt-BR", {
          day: "2-digit",
          month: "2-digit",
        }),
      }));
  }, [filteredSales]);

  const maxChartValue =
    salesByDay.length > 0 ? Math.max(...salesByDay.map((item) => item.value)) : 0;

  const latestSales = [...filteredSales]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 5);

  const recentActivities = [...filteredActivities]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 5);

  const isSameMonth = (date: string) =>
    new Date(date).toISOString().slice(0, 7) === currentMonth;

  const monthlySales = sales.filter((sale) => isSameMonth(sale.date));
  const monthlyRevenue = monthlySales.reduce((sum, sale) => sum + sale.amount, 0);
  const monthlyNewCustomers = customers.filter((customer) =>
    customer.createdAt ? isSameMonth(customer.createdAt) : false,
  ).length;
  const monthlyVisits = activities.filter(
    (activity) => activity.type.toLowerCase() === "visita" && isSameMonth(activity.date),
  ).length;

  const topCustomers = useMemo(() => {
    const bucket: Record<string, { total: number; count: number; name: string }> = {};
    filteredSales.forEach((sale) => {
      const name = getCustomerName(sale.customerId);
      bucket[sale.customerId] = bucket[sale.customerId] ?? {
        total: 0,
        count: 0,
        name,
      };
      bucket[sale.customerId].total += sale.amount;
      bucket[sale.customerId].count += 1;
    });
    return Object.values(bucket)
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);
  }, [filteredSales, customers]);

  const resolvedTargets = useMemo(() => {
    if (!isAdmin || sellerGoals.length === 0) {
      return {
        revenueTarget: goals.revenueTarget,
        salesTarget: goals.salesTarget,
        customersTarget: goals.customersTarget,
        visitsTarget: goals.visitsTarget,
      };
    }

    return sellerGoals.reduce(
      (acc, goalItem) => ({
        revenueTarget: acc.revenueTarget + goalItem.revenueTarget,
        salesTarget: acc.salesTarget + goalItem.salesTarget,
        customersTarget: acc.customersTarget + goalItem.customersTarget,
        visitsTarget: acc.visitsTarget + goalItem.visitsTarget,
      }),
      {
        revenueTarget: 0,
        salesTarget: 0,
        customersTarget: 0,
        visitsTarget: 0,
      },
    );
  }, [goals, isAdmin, sellerGoals]);

  const goalProgress = {
    revenue: resolvedTargets.revenueTarget
      ? Math.min((monthlyRevenue / resolvedTargets.revenueTarget) * 100, 150)
      : 0,
    sales: resolvedTargets.salesTarget
      ? Math.min((monthlySales.length / resolvedTargets.salesTarget) * 100, 150)
      : 0,
    customers: resolvedTargets.customersTarget
      ? Math.min((monthlyNewCustomers / resolvedTargets.customersTarget) * 100, 150)
      : 0,
    visits: resolvedTargets.visitsTarget
      ? Math.min((monthlyVisits / resolvedTargets.visitsTarget) * 100, 150)
      : 0,
  };

  const sellerStats = useMemo<SellerStat[]>(() => {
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

    return sellers
      .map((seller) => {
        const sellerPeriodSales = filteredSales.filter((sale) => sale.sellerId === seller.id);
        const sellerTotal = sellerPeriodSales.reduce((sum, sale) => sum + sale.amount, 0);
        const sellerCount = sellerPeriodSales.length;
        const sellerAvg = sellerCount > 0 ? sellerTotal / sellerCount : 0;

        const ownedCustomers = customers.filter((customer) => customer.ownerId === seller.id);
        const inactiveCustomers = ownedCustomers.filter((customer) => {
          const lastSale = latestSaleByCustomer.get(customer.id);
          if (!lastSale) return true;
          const daysSince = Math.floor(
            (now - new Date(lastSale.date).getTime()) / 86400000,
          );
          return daysSince > INACTIVE_DAYS;
        }).length;

        return {
          sellerId: seller.id,
          sellerName: seller.nickname ?? seller.name,
          sellerEmail: seller.email,
          totalValue: sellerTotal,
          salesCount: sellerCount,
          averageTicket: sellerAvg,
          ownedCustomers: ownedCustomers.length,
          activeCustomers: Math.max(ownedCustomers.length - inactiveCustomers, 0),
          inactiveCustomers,
        };
      })
      .sort((a, b) => b.totalValue - a.totalValue || b.salesCount - a.salesCount);
  }, [isAdmin, sellers, sales, filteredSales, customers]);

  const topSeller = sellerStats[0];
  const bottomSeller =
    sellerStats.length > 0
      ? [...sellerStats].sort(
          (a, b) => a.totalValue - b.totalValue || a.salesCount - b.salesCount,
        )[0]
      : undefined;
  const inactiveTotal = sellerStats.reduce((sum, item) => sum + item.inactiveCustomers, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm text-slate-500">Periodo</p>
          <h2 className="text-lg font-semibold text-slate-900">Dados filtrados</h2>
        </div>
        <div className="flex items-center gap-2 text-sm flex-wrap">
          <label className="text-slate-600">Selecionar</label>
          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            className="border border-slate-200 rounded-lg px-2 py-1 text-sm"
          >
            {filterOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {filter === "custom" && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
                className="border border-slate-200 rounded-lg px-2 py-1 text-sm"
              />
              <span className="text-slate-500">ate</span>
              <input
                type="date"
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
                className="border border-slate-200 rounded-lg px-2 py-1 text-sm"
              />
            </div>
          )}
          {isAdmin && (
            <button
              onClick={handleSendEmails}
              disabled={sendingEmails}
              className="rounded-lg bg-brand-navy hover:bg-brand-navy-light px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              {sendingEmails ? "Enviando e-mails..." : "Enviar alertas por e-mail"}
            </button>
          )}
        </div>
      </div>

      {emailFeedback && (
        <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-700">
          {emailFeedback}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          Carregando dashboard...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
            <StatCard
              title="Total de vendas"
              value={totalSales.toString()}
              accent="bg-brand-red/15 text-brand-red"
            />
            <StatCard
              title="Clientes ativos"
              value={customers.length.toString()}
              accent="bg-brand-navy/15 text-brand-navy"
            />
            <StatCard
              title="Valor total"
              value={formatCurrency(totalValue)}
              accent="bg-brand-navy-light/15 text-brand-navy-light"
            />
            <StatCard
              title="Ticket medio"
              value={formatCurrency(avgTicket || 0)}
              accent="bg-slate-100 text-slate-700"
            />
            <StatCard
              title="Vendas perdidas"
              value={`${lostSalesCount} (${formatCurrency(lostSalesValue)})`}
              accent="bg-brand-red/20 text-brand-red"
            />
          </div>

          {isAdmin && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                  <p className="text-sm text-slate-500">Maior vendedor do periodo</p>
                  <p className="text-lg font-semibold text-slate-900 mt-2">
                    {topSeller ? topSeller.sellerName : "-"}
                  </p>
                  <p className="text-sm text-slate-600">
                    {topSeller ? `${formatCurrency(topSeller.totalValue)} (${topSeller.salesCount} venda(s))` : "Sem dados"}
                  </p>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                  <p className="text-sm text-slate-500">Menor vendedor do periodo</p>
                  <p className="text-lg font-semibold text-slate-900 mt-2">
                    {bottomSeller ? bottomSeller.sellerName : "-"}
                  </p>
                  <p className="text-sm text-slate-600">
                    {bottomSeller ? `${formatCurrency(bottomSeller.totalValue)} (${bottomSeller.salesCount} venda(s))` : "Sem dados"}
                  </p>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                  <p className="text-sm text-slate-500">
                    Clientes inativos ({">"}{INACTIVE_DAYS} dias)
                  </p>
                  <p className="text-lg font-semibold text-slate-900 mt-2">{inactiveTotal}</p>
                  <p className="text-sm text-slate-600">Somando todos os vendedores</p>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
                <div className="mb-4">
                  <p className="text-sm text-slate-500">Gestao comercial</p>
                  <h3 className="text-lg font-semibold text-slate-900">Ranking de vendedores</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                        <th className="pb-2">Vendedor</th>
                        <th className="pb-2">Faturamento</th>
                        <th className="pb-2">Vendas</th>
                        <th className="pb-2">Ticket medio</th>
                        <th className="pb-2">Clientes ativos</th>
                        <th className="pb-2">Clientes inativos</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {sellerStats.map((item) => (
                        <tr key={item.sellerId} className="hover:bg-slate-50">
                          <td className="py-3">
                            <Link
                              to={`/vendedores?sellerId=${encodeURIComponent(item.sellerId)}`}
                              className="font-semibold text-slate-900 hover:text-brand-navy hover:underline underline-offset-2"
                            >
                              {item.sellerName}
                            </Link>
                            <div className="text-xs text-slate-500">{item.sellerEmail}</div>
                          </td>
                          <td className="py-3 font-semibold">{formatCurrency(item.totalValue)}</td>
                          <td className="py-3">{item.salesCount}</td>
                          <td className="py-3">{formatCurrency(item.averageTicket)}</td>
                          <td className="py-3">{item.activeCustomers}</td>
                          <td className="py-3 text-red-700 font-semibold">{item.inactiveCustomers}</td>
                        </tr>
                      ))}
                      {sellerStats.length === 0 && (
                        <tr>
                          <td className="py-4 text-slate-500 text-sm" colSpan={6}>
                            Nenhum vendedor encontrado.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm xl:col-span-2">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-sm text-slate-500">Ultimos dias</p>
                  <h3 className="text-lg font-semibold text-slate-900">Vendas por dia</h3>
                </div>
              </div>
              {salesByDay.length === 0 ? (
                <p className="text-slate-500 text-sm">Ainda nao ha vendas no periodo filtrado.</p>
              ) : (
                <div className="h-56 flex items-end gap-4">
                  {salesByDay.map((item) => {
                    const height = maxChartValue
                      ? Math.max((item.value / maxChartValue) * 100, 10)
                      : 0;
                    return (
                      <div key={item.date} className="flex-1 flex flex-col items-center gap-2 h-full">
                        <div className="w-full flex-1 flex items-end">
                          <div
                            className="w-full rounded-t-lg bg-brand-navy transition-all duration-300"
                            style={{ height: `${height}%` }}
                            title={`${item.label} - ${formatCurrency(item.value)}`}
                          />
                        </div>
                        <div className="text-xs text-slate-600">{item.label}</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-sm text-slate-500">Proximos passos</p>
                  <h3 className="text-lg font-semibold text-slate-900">Agenda rapida</h3>
                </div>
              </div>
              <div className="space-y-3">
                {recentActivities.slice(0, 4).map((activity) => (
                  <div key={activity.id} className="border border-slate-100 rounded-lg p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-800">{activity.type}</span>
                      <span className="text-xs text-slate-500">{formatDate(activity.date)}</span>
                    </div>
                    <p className="text-sm text-slate-700">{getCustomerName(activity.customerId)}</p>
                    {activity.notes && <p className="text-xs text-slate-500 mt-1">{activity.notes}</p>}
                  </div>
                ))}
                {recentActivities.length === 0 && (
                  <p className="text-sm text-slate-500">Nenhuma atividade agendada.</p>
                )}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-sm text-slate-500">Metas do mes</p>
                <h3 className="text-lg font-semibold text-slate-900">Progresso ({currentMonth})</h3>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <ProgressBar
                label="Faturamento"
                value={monthlyRevenue}
                target={resolvedTargets.revenueTarget}
                percent={goalProgress.revenue}
                formatter={formatCurrency}
              />
              <ProgressBar
                label="Numero de vendas"
                value={monthlySales.length}
                target={resolvedTargets.salesTarget}
                percent={goalProgress.sales}
              />
              <ProgressBar
                label="Novos clientes"
                value={monthlyNewCustomers}
                target={resolvedTargets.customersTarget}
                percent={goalProgress.customers}
              />
              <ProgressBar
                label="Visitas"
                value={monthlyVisits}
                target={resolvedTargets.visitsTarget}
                percent={goalProgress.visits}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-sm text-slate-500">Pipeline</p>
                  <h3 className="text-lg font-semibold text-slate-900">Status das vendas</h3>
                </div>
              </div>
              <div className="space-y-3">
                {(["Em andamento", "Fechada", "Perdida"] as SaleStatus[]).map((status) => {
                  const item = salesByStatus[status];
                  const maxValue = Math.max(
                    salesByStatus["Em andamento"].value,
                    salesByStatus["Fechada"].value,
                    salesByStatus["Perdida"].value,
                    1,
                  );
                  const width = Math.max((item.value / maxValue) * 100, 6);
                  const colors: Record<SaleStatus, string> = {
                    "Em andamento": "bg-brand-navy-light",
                    Fechada: "bg-brand-navy",
                    Perdida: "bg-brand-red",
                  };
                  return (
                    <div key={status} className="space-y-1">
                      <div className="flex justify-between text-sm text-slate-700">
                        <span>{status}</span>
                        <span>
                          {item.count} - {formatCurrency(item.value)}
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div className={`h-full ${colors[status]}`} style={{ width: `${width}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-sm text-slate-500">Relacao</p>
                  <h3 className="text-lg font-semibold text-slate-900">Top clientes por valor</h3>
                </div>
              </div>
              <div className="space-y-3">
                {topCustomers.map((customer) => (
                  <div
                    key={customer.name}
                    className="flex items-center justify-between text-sm border border-slate-100 rounded-lg px-3 py-2"
                  >
                    <div className="text-slate-800 font-semibold">{customer.name}</div>
                    <div className="text-right">
                      <div className="text-slate-900 font-semibold">{formatCurrency(customer.total)}</div>
                      <div className="text-xs text-slate-500">{customer.count} venda(s)</div>
                    </div>
                  </div>
                ))}
                {topCustomers.length === 0 && (
                  <p className="text-sm text-slate-500">Nenhuma venda para calcular ranking.</p>
                )}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-sm text-slate-500">Movimento</p>
                  <h3 className="text-lg font-semibold text-slate-900">Atividades recentes</h3>
                </div>
              </div>
              <div className="space-y-3">
                {recentActivities.map((activity) => (
                  <div key={activity.id} className="border border-slate-100 rounded-lg p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-800">{activity.type}</span>
                      <span className="text-xs text-slate-500">{formatDate(activity.date)}</span>
                    </div>
                    <p className="text-sm text-slate-700">{getCustomerName(activity.customerId)}</p>
                    {activity.notes && <p className="text-xs text-slate-500 mt-1">{activity.notes}</p>}
                  </div>
                ))}
                {recentActivities.length === 0 && (
                  <p className="text-sm text-slate-500">Nenhuma atividade recente.</p>
                )}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-sm text-slate-500">Ultimas entradas</p>
                <h3 className="text-lg font-semibold text-slate-900">Vendas recentes</h3>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                    <th className="pb-2">Cliente</th>
                    <th className="pb-2">Valor</th>
                    <th className="pb-2">Status</th>
                    <th className="pb-2">Data</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {latestSales.map((sale) => (
                    <tr key={sale.id} className="hover:bg-slate-50">
                      <td className="py-3">{getCustomerName(sale.customerId)}</td>
                      <td className="py-3 font-semibold">{formatCurrency(sale.amount)}</td>
                      <td className="py-3">
                        <span className="inline-flex px-2 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                          {sale.status}
                        </span>
                      </td>
                      <td className="py-3">{formatDate(sale.date)}</td>
                    </tr>
                  ))}
                  {latestSales.length === 0 && (
                    <tr>
                      <td className="py-4 text-slate-500 text-sm" colSpan={4}>
                        Nenhuma venda ainda.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

type StatCardProps = {
  title: string;
  value: string;
  accent: string;
};

function StatCard({ title, value, accent }: StatCardProps) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
      <p className="text-sm text-slate-500">{title}</p>
      <div className="flex items-center justify-between mt-3">
        <span className="text-2xl font-bold text-slate-900">{value}</span>
        <span className={`text-xs font-semibold px-3 py-1 rounded-full ${accent}`}>ao vivo</span>
      </div>
    </div>
  );
}

function getRange(filter: string, start: string, end: string) {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  switch (filter) {
    case "today":
      return { start: today, end: today };
    case "7": {
      const date = new Date();
      date.setDate(date.getDate() - 6);
      return { start: date.toISOString().slice(0, 10), end: today };
    }
    case "30": {
      const date = new Date();
      date.setDate(date.getDate() - 29);
      return { start: date.toISOString().slice(0, 10), end: today };
    }
    case "month": {
      const first = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
      const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);
      return { start: first, end: last };
    }
    case "custom":
      return { start: start || today, end: end || today };
    case "year": {
      const first = new Date(now.getFullYear(), 0, 1).toISOString().slice(0, 10);
      const last = new Date(now.getFullYear(), 12, 0).toISOString().slice(0, 10);
      return { start: first, end: last };
    }
    default:
      return { start: "", end: "" };
  }
}

function isWithinRange(date: Date, start: string, end: string) {
  const time = date.getTime();
  const startTime = start ? new Date(start).getTime() : -Infinity;
  const endTime = end ? new Date(end).getTime() : Infinity;
  return time >= startTime && time <= endTime;
}

type ProgressProps = {
  label: string;
  value: number;
  target: number;
  percent: number;
  formatter?: (v: number) => string;
};

function ProgressBar({ label, value, target, percent, formatter }: ProgressProps) {
  const displayValue = formatter ? formatter(value) : value.toString();
  const displayTarget = formatter ? formatter(target || 0) : target.toString();

  return (
    <div className="space-y-2">
      <div className="flex justify-between text-sm text-slate-700">
        <span>{label}</span>
        <span>
          {displayValue} / {displayTarget}
        </span>
      </div>
      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
        <div
          className="h-full bg-brand-navy rounded-full transition-all"
          style={{ width: `${Math.min(percent, 150)}%` }}
        />
      </div>
      <div className="text-xs text-slate-500">{percent.toFixed(0)}%</div>
    </div>
  );
}
