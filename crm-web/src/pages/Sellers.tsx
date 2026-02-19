import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  getActivities,
  getCustomers,
  getSales,
  getSellers,
  type Activity,
  type Customer,
  type Sale,
  type Seller,
} from "../services/crmStore";
import { formatCurrency, formatDate } from "../utils/formatters";

const INACTIVE_DAYS = 45;
const filterOptions = [
  { value: "today", label: "Hoje" },
  { value: "7", label: "Ultimos 7 dias" },
  { value: "30", label: "Ultimos 30 dias" },
  { value: "month", label: "Mes atual" },
  { value: "year", label: "Ano atual" },
  { value: "all", label: "Tudo" },
  { value: "custom", label: "Personalizado" },
];

export function Sellers() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [selectedSellerId, setSelectedSellerId] = useState(
    searchParams.get("sellerId") ?? "",
  );
  const [filter, setFilter] = useState("month");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const [sellerList, customerList, salesList, activityList] =
        await Promise.all([
          getSellers(),
          getCustomers(),
          getSales(),
          getActivities(),
        ]);
      setSellers(sellerList);
      setCustomers(customerList);
      setSales(salesList);
      setActivities(activityList);

      const initialSellerId =
        searchParams.get("sellerId") ?? sellerList[0]?.id ?? "";
      setSelectedSellerId(initialSellerId);
      if (initialSellerId) {
        setSearchParams({ sellerId: initialSellerId }, { replace: true });
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Falha ao carregar vendedores",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const selectedSeller =
    sellers.find((seller) => seller.id === selectedSellerId) ?? null;

  const range = getRange(filter, startDate, endDate);

  const sellerSalesAll = useMemo(
    () => sales.filter((sale) => sale.sellerId === selectedSellerId),
    [sales, selectedSellerId],
  );
  const sellerSales = useMemo(
    () =>
      sellerSalesAll.filter((sale) =>
        isWithinRange(new Date(sale.date), range.start, range.end),
      ),
    [sellerSalesAll, range],
  );
  const sellerActivities = useMemo(
    () =>
      activities
        .filter((activity) => activity.sellerId === selectedSellerId)
        .filter((activity) =>
          isWithinRange(new Date(activity.date), range.start, range.end),
        )
        .sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
        ),
    [activities, selectedSellerId, range],
  );

  const sellerCustomers = useMemo(
    () => customers.filter((customer) => customer.ownerId === selectedSellerId),
    [customers, selectedSellerId],
  );

  const latestSaleByCustomer = useMemo(() => {
    const map = new Map<string, Sale>();
    [...sellerSalesAll]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .forEach((sale) => {
        if (!map.has(sale.customerId)) {
          map.set(sale.customerId, sale);
        }
      });
    return map;
  }, [sellerSalesAll]);

  const customerRows = useMemo(() => {
    const now = Date.now();
    return sellerCustomers.map((customer) => {
      const lastSale = latestSaleByCustomer.get(customer.id);
      const daysSince = lastSale
        ? Math.floor((now - new Date(lastSale.date).getTime()) / 86400000)
        : undefined;
      const inactive = daysSince === undefined || daysSince > INACTIVE_DAYS;
      return {
        customer,
        lastSale,
        daysSince,
        inactive,
      };
    });
  }, [sellerCustomers, latestSaleByCustomer]);

  const inactiveCustomers = customerRows.filter((row) => row.inactive);
  const activeCustomers = customerRows.length - inactiveCustomers.length;
  const totalValue = sellerSales.reduce((sum, sale) => sum + sale.amount, 0);
  const salesCount = sellerSales.length;
  const ticket = salesCount > 0 ? totalValue / salesCount : 0;

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm text-slate-500">Painel de vendedor</p>
            <h2 className="text-xl font-semibold text-slate-900">
              Perfil do vendedor
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Selecione um vendedor para ver performance, clientes e agenda.
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm text-slate-700">
              <span className="block mb-1">Vendedor</span>
              <select
                value={selectedSellerId}
                onChange={(event) => {
                  const sellerId = event.target.value;
                  setSelectedSellerId(sellerId);
                  setSearchParams({ sellerId }, { replace: true });
                }}
                className="border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white"
              >
                {sellers.map((seller) => (
                  <option key={seller.id} value={seller.id}>
                    {seller.nickname ? `${seller.nickname} (${seller.name})` : seller.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-sm text-slate-700">
              <span className="block mb-1">Periodo</span>
              <select
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                className="border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white"
              >
                {filterOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            {filter === "custom" && (
              <>
                <label className="text-sm text-slate-700">
                  <span className="block mb-1">Inicio</span>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(event) => setStartDate(event.target.value)}
                    className="border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white"
                  />
                </label>
                <label className="text-sm text-slate-700">
                  <span className="block mb-1">Fim</span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(event) => setEndDate(event.target.value)}
                    className="border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white"
                  />
                </label>
              </>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-6 text-sm text-slate-500">
          Carregando perfil...
        </div>
      ) : !selectedSeller ? (
        <div className="bg-white rounded-xl border border-slate-200 p-6 text-sm text-slate-500">
          Nenhum vendedor encontrado.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
              <p className="text-sm text-slate-500">Vendedor</p>
              <div className="mt-3 flex items-center gap-3">
                {selectedSeller.avatarUrl ? (
                  <img
                    src={selectedSeller.avatarUrl}
                    alt={selectedSeller.nickname ?? selectedSeller.name}
                    className="h-11 w-11 rounded-full border border-slate-200 object-cover"
                  />
                ) : (
                  <div className="h-11 w-11 rounded-full border border-slate-200 bg-brand-navy text-white text-sm font-semibold flex items-center justify-center">
                    {getInitials(selectedSeller.nickname ?? selectedSeller.name)}
                  </div>
                )}
                <div>
                  <div className="font-semibold text-slate-900">
                    {selectedSeller.nickname ?? selectedSeller.name}
                  </div>
                  <div className="text-xs text-slate-500">
                    {selectedSeller.name} - {selectedSeller.email}
                  </div>
                </div>
              </div>
            </div>
            <StatCard
              title="Faturamento"
              value={formatCurrency(totalValue)}
              subtitle={`${salesCount} venda(s)`}
            />
            <StatCard
              title="Ticket medio"
              value={formatCurrency(ticket)}
              subtitle="No periodo"
            />
            <StatCard
              title="Clientes ativos"
              value={activeCustomers.toString()}
              subtitle={`${customerRows.length} total`}
            />
            <StatCard
              title={`Inativos (>${INACTIVE_DAYS}d)`}
              value={inactiveCustomers.length.toString()}
              subtitle="Carteira do vendedor"
            />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
              <h3 className="text-lg font-semibold text-slate-900">
                Clientes do vendedor
              </h3>
              <div className="overflow-x-auto mt-4">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                      <th className="pb-2">Cliente</th>
                      <th className="pb-2">Ultima venda</th>
                      <th className="pb-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {customerRows.map((row) => (
                      <tr key={row.customer.id} className="hover:bg-slate-50">
                        <td className="py-3">
                          <div className="font-semibold text-slate-900">
                            {row.customer.name}
                          </div>
                          <div className="text-xs text-slate-500">
                            {row.customer.email}
                          </div>
                        </td>
                        <td className="py-3">
                          {row.lastSale ? (
                            <div>
                              <div>{formatDate(row.lastSale.date)}</div>
                              <div className="text-xs text-slate-500">
                                {formatCurrency(row.lastSale.amount)}
                              </div>
                            </div>
                          ) : (
                            "-"
                          )}
                        </td>
                        <td className="py-3">
                          <span
                            className={`inline-flex px-2 py-1 rounded-full text-xs font-semibold ${
                              row.inactive
                                ? "bg-red-100 text-red-700"
                                : "bg-emerald-100 text-emerald-700"
                            }`}
                          >
                            {row.inactive
                              ? `Inativo${
                                  row.daysSince !== undefined
                                    ? ` (${row.daysSince}d)`
                                    : ""
                                }`
                              : "Ativo"}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {customerRows.length === 0 && (
                      <tr>
                        <td className="py-4 text-sm text-slate-500" colSpan={3}>
                          Nenhum cliente vinculado.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
              <h3 className="text-lg font-semibold text-slate-900">
                Ultimas vendas
              </h3>
              <div className="overflow-x-auto mt-4">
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
                    {sellerSales
                      .sort(
                        (a, b) =>
                          new Date(b.date).getTime() - new Date(a.date).getTime(),
                      )
                      .slice(0, 10)
                      .map((sale) => (
                        <tr key={sale.id} className="hover:bg-slate-50">
                          <td className="py-3">
                            {customers.find((c) => c.id === sale.customerId)?.name ??
                              "Cliente"}
                          </td>
                          <td className="py-3 font-semibold">
                            {formatCurrency(sale.amount)}
                          </td>
                          <td className="py-3">
                            <span className="inline-flex px-2 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700">
                              {sale.status}
                            </span>
                          </td>
                          <td className="py-3">{formatDate(sale.date)}</td>
                        </tr>
                      ))}
                    {sellerSales.length === 0 && (
                      <tr>
                        <td className="py-4 text-sm text-slate-500" colSpan={4}>
                          Nenhuma venda no periodo selecionado.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
            <h3 className="text-lg font-semibold text-slate-900">
              Agenda do vendedor
            </h3>
            <div className="space-y-3 mt-4">
              {sellerActivities.slice(0, 8).map((activity) => (
                <div
                  key={activity.id}
                  className="border border-slate-100 rounded-lg p-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-800">
                      {activity.type}
                    </span>
                    <span className="text-xs text-slate-500">
                      {formatDate(activity.date)}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700">
                    {customers.find((customer) => customer.id === activity.customerId)
                      ?.name ?? "Cliente"}
                  </p>
                  {activity.notes && (
                    <p className="text-xs text-slate-500 mt-1">{activity.notes}</p>
                  )}
                </div>
              ))}
              {sellerActivities.length === 0 && (
                <p className="text-sm text-slate-500">
                  Nenhuma atividade no periodo selecionado.
                </p>
              )}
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
  subtitle: string;
};

function StatCard({ title, value, subtitle }: StatCardProps) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
      <p className="text-sm text-slate-500">{title}</p>
      <div className="mt-3">
        <span className="text-2xl font-bold text-slate-900">{value}</span>
        <div className="text-xs text-slate-500 mt-1">{subtitle}</div>
      </div>
    </div>
  );
}

function getInitials(value: string) {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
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
      const first = new Date(now.getFullYear(), now.getMonth(), 1)
        .toISOString()
        .slice(0, 10);
      const last = new Date(now.getFullYear(), now.getMonth() + 1, 0)
        .toISOString()
        .slice(0, 10);
      return { start: first, end: last };
    }
    case "year": {
      const first = new Date(now.getFullYear(), 0, 1).toISOString().slice(0, 10);
      const last = new Date(now.getFullYear(), 12, 0).toISOString().slice(0, 10);
      return { start: first, end: last };
    }
    case "custom":
      return { start: start || today, end: end || today };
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

