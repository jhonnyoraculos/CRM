import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  getActivities,
  getCustomers,
  getSales,
  type Activity,
  type Customer,
  type Sale,
} from "../services/crmStore";
import { formatCurrency, formatDate } from "../utils/formatters";

type ResultItem = {
  id: string;
  type: "cliente" | "venda" | "atividade";
  title: string;
  subtitle: string;
  href: string;
};

const MAX_RESULTS = 10;

export function GlobalSearch() {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (!containerRef.current) return;
      if (!containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (!open || q.length < 2) return;

    const timeoutId = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const [customerList, salesList, activityList] = await Promise.all([
          getCustomers(),
          getSales(),
          getActivities(),
        ]);
        setCustomers(customerList);
        setSales(salesList);
        setActivities(activityList);
      } catch (requestError) {
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Falha ao buscar dados",
        );
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => window.clearTimeout(timeoutId);
  }, [query, open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];

    const customerMap = new Map(customers.map((customer) => [customer.id, customer]));

    const matchesCustomer = (customer: Customer) =>
      customer.name.toLowerCase().includes(q) ||
      customer.email.toLowerCase().includes(q) ||
      customer.phone.toLowerCase().includes(q);

    const matchesSale = (sale: Sale) => {
      const customerName = customerMap.get(sale.customerId)?.name ?? "";
      const items = (sale.items ?? []).join(" ").toLowerCase();
      return (
        customerName.toLowerCase().includes(q) ||
        items.includes(q) ||
        sale.status.toLowerCase().includes(q)
      );
    };

    const matchesActivity = (activity: Activity) => {
      const customerName = customerMap.get(activity.customerId)?.name ?? "";
      return (
        activity.type.toLowerCase().includes(q) ||
        (activity.notes ?? "").toLowerCase().includes(q) ||
        customerName.toLowerCase().includes(q)
      );
    };

    const customerResults: ResultItem[] = customers
      .filter(matchesCustomer)
      .map((customer) => ({
        id: customer.id,
        type: "cliente",
        title: customer.name,
        subtitle: `${customer.email} | ${customer.phone}`,
        href: `/clientes/${customer.id}`,
      }));

    const salesResults: ResultItem[] = sales
      .filter(matchesSale)
      .slice(0, MAX_RESULTS)
      .map((sale) => ({
        id: sale.id,
        type: "venda",
        title: `${formatCurrency(sale.amount)} | ${sale.status}`,
        subtitle: `${customerMap.get(sale.customerId)?.name ?? "Cliente"} | ${formatDate(
          sale.date,
        )}`,
        href: "/vendas",
      }));

    const activityResults: ResultItem[] = activities
      .filter(matchesActivity)
      .slice(0, MAX_RESULTS)
      .map((activity) => ({
        id: activity.id,
        type: "atividade",
        title: activity.type,
        subtitle: `${customerMap.get(activity.customerId)?.name ?? "Cliente"} | ${formatDate(
          activity.date,
        )}`,
        href: "/agenda",
      }));

    return [...customerResults, ...salesResults, ...activityResults].slice(0, MAX_RESULTS);
  }, [activities, customers, query, sales]);

  return (
    <div ref={containerRef} className="relative w-full max-w-sm">
      <input
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder="Buscar cliente, venda, item..."
        className="w-full rounded-lg border border-white/30 bg-white/10 px-3 py-2 text-sm text-white placeholder-white/60 focus:outline-none focus:ring-2 focus:ring-white/40"
      />

      {open && query.trim().length > 1 && (
        <div className="absolute mt-2 w-full rounded-lg border border-slate-200 bg-white shadow-xl z-50 max-h-[420px] overflow-y-auto">
          {loading && <div className="px-4 py-3 text-sm text-slate-500">Buscando...</div>}
          {error && (
            <div className="px-4 py-3 text-sm text-red-600 border-b border-slate-100">{error}</div>
          )}
          {!loading && !error && results.length === 0 && (
            <div className="px-4 py-3 text-sm text-slate-500">Nenhum resultado encontrado.</div>
          )}
          {!loading &&
            results.map((item) => (
              <button
                key={`${item.type}-${item.id}`}
                onClick={() => {
                  setOpen(false);
                  setQuery("");
                  navigate(item.href);
                }}
                className="w-full text-left px-4 py-3 hover:bg-slate-50 border-b border-slate-100 last:border-b-0"
              >
                <div className="text-xs uppercase tracking-wide text-slate-500">{item.type}</div>
                <div className="text-sm font-semibold text-slate-900">{item.title}</div>
                <div className="text-xs text-slate-500">{item.subtitle}</div>
              </button>
            ))}
        </div>
      )}
    </div>
  );
}
