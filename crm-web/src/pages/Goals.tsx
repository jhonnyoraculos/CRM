import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import {
  getGoals,
  getSellerGoals,
  getSellers,
  setGoals,
  type Goals,
  type Seller,
} from "../services/crmStore";
import { formatCurrency } from "../utils/formatters";

const monthKey = () => new Date().toISOString().slice(0, 7);

type GoalsForm = {
  revenueTarget: string;
  salesTarget: string;
  customersTarget: string;
  visitsTarget: string;
};

export function Goals() {
  const { user } = useAuth();
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [sellerGoals, setSellerGoals] = useState<Goals[]>([]);
  const [selectedSellerId, setSelectedSellerId] = useState("");
  const [form, setForm] = useState<GoalsForm>({
    revenueTarget: "0",
    salesTarget: "0",
    customersTarget: "0",
    visitsTarget: "0",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const month = monthKey();
  const isAdmin = user?.role === "admin";

  const loadSellerGoals = async (sellerId: string) => {
    const [currentGoal, allSellerGoals] = await Promise.all([
      getGoals(month, sellerId),
      getSellerGoals(month),
    ]);

    setForm({
      revenueTarget: currentGoal.revenueTarget.toString(),
      salesTarget: currentGoal.salesTarget.toString(),
      customersTarget: currentGoal.customersTarget.toString(),
      visitsTarget: currentGoal.visitsTarget.toString(),
    });
    setSellerGoals(allSellerGoals);
  };

  useEffect(() => {
    const loadData = async () => {
      if (!isAdmin) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");
      try {
        const sellerList = await getSellers();
        setSellers(sellerList);

        const defaultSellerId = sellerList[0]?.id ?? "";
        setSelectedSellerId(defaultSellerId);

        if (defaultSellerId) {
          await loadSellerGoals(defaultSellerId);
        } else {
          setSellerGoals([]);
        }
      } catch (requestError) {
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Falha ao carregar metas",
        );
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [isAdmin, month]);

  const handleSellerChange = async (sellerId: string) => {
    setSelectedSellerId(sellerId);
    setError("");

    if (!sellerId) {
      setForm({
        revenueTarget: "0",
        salesTarget: "0",
        customersTarget: "0",
        visitsTarget: "0",
      });
      return;
    }

    try {
      await loadSellerGoals(sellerId);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Falha ao carregar metas do vendedor",
      );
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!isAdmin || !selectedSellerId) return;

    setSaving(true);
    setSaved(false);
    setError("");
    try {
      await setGoals({
        month,
        sellerId: selectedSellerId,
        revenueTarget: Number(form.revenueTarget) || 0,
        salesTarget: Number(form.salesTarget) || 0,
        customersTarget: Number(form.customersTarget) || 0,
        visitsTarget: Number(form.visitsTarget) || 0,
      });
      await loadSellerGoals(selectedSellerId);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2500);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Falha ao salvar metas",
      );
    } finally {
      setSaving(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="max-w-3xl bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-slate-900">Metas mensais</h1>
        <p className="text-sm text-slate-600 mt-2">
          Somente administradores podem editar metas.
        </p>
      </div>
    );
  }

  const selectedSeller = sellers.find((seller) => seller.id === selectedSellerId);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-slate-900">Metas por vendedor</h1>
        <p className="text-sm text-slate-600">
          Defina as metas individuais do mes {month}. Cada vendedor passa a ter meta propria.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4"
      >
        {loading ? (
          <p className="text-sm text-slate-500">Carregando metas...</p>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="text-sm font-medium text-slate-700 space-y-1 block">
                <span>Vendedor</span>
                <select
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 focus:ring-2 focus:ring-brand-navy focus:outline-none"
                  value={selectedSellerId}
                  onChange={(event) => void handleSellerChange(event.target.value)}
                >
                  {sellers.map((seller) => (
                    <option key={seller.id} value={seller.id}>
                      {(seller.nickname ?? seller.name)} ({seller.email})
                    </option>
                  ))}
                </select>
              </label>

              <div className="text-sm text-slate-600 flex items-end pb-2">
                {selectedSeller ? `Editando metas de ${selectedSeller.nickname ?? selectedSeller.name}` : "Nenhum vendedor encontrado"}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field
                label="Meta de faturamento (R$)"
                value={form.revenueTarget}
                onChange={(value) =>
                  setForm((prev) => ({ ...prev, revenueTarget: value }))
                }
                type="number"
                min={0}
                step={100}
              />
              <Field
                label="Meta de numero de vendas"
                value={form.salesTarget}
                onChange={(value) =>
                  setForm((prev) => ({ ...prev, salesTarget: value }))
                }
                type="number"
                min={0}
                step={1}
              />
              <Field
                label="Meta de novos clientes"
                value={form.customersTarget}
                onChange={(value) =>
                  setForm((prev) => ({ ...prev, customersTarget: value }))
                }
                type="number"
                min={0}
                step={1}
              />
              <Field
                label="Meta de visitas"
                value={form.visitsTarget}
                onChange={(value) =>
                  setForm((prev) => ({ ...prev, visitsTarget: value }))
                }
                type="number"
                min={0}
                step={1}
              />
            </div>
          </>
        )}

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading || saving || !selectedSellerId}
          className="px-4 py-3 rounded-lg bg-brand-navy text-white font-semibold hover:bg-brand-navy-light transition disabled:opacity-60"
        >
          {saving ? "Salvando..." : "Salvar metas do vendedor"}
        </button>
        {saved && <span className="text-sm text-emerald-600 ml-3">Metas salvas.</span>}
      </form>

      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Resumo de metas do mes</h2>
        <div className="overflow-x-auto mt-4">
          <table className="w-full border-collapse">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="pb-2">Vendedor</th>
                <th className="pb-2">Faturamento</th>
                <th className="pb-2">Vendas</th>
                <th className="pb-2">Novos clientes</th>
                <th className="pb-2">Visitas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {sellers.map((seller) => {
                const goal = sellerGoals.find((item) => item.sellerId === seller.id);
                return (
                  <tr key={seller.id} className="hover:bg-slate-50">
                    <td className="py-3">
                      <div className="font-semibold text-slate-900">{seller.nickname ?? seller.name}</div>
                      <div className="text-xs text-slate-500">{seller.email}</div>
                    </td>
                    <td className="py-3">{formatCurrency(goal?.revenueTarget ?? 0)}</td>
                    <td className="py-3">{goal?.salesTarget ?? 0}</td>
                    <td className="py-3">{goal?.customersTarget ?? 0}</td>
                    <td className="py-3">{goal?.visitsTarget ?? 0}</td>
                  </tr>
                );
              })}
              {sellers.length === 0 && (
                <tr>
                  <td className="py-4 text-sm text-slate-500" colSpan={5}>
                    Nenhum vendedor encontrado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

type FieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  min?: number;
  step?: number;
};

function Field({ label, value, onChange, type = "text", min, step }: FieldProps) {
  return (
    <label className="text-sm font-medium text-slate-700 space-y-1 block">
      <span>{label}</span>
      <input
        className="w-full border border-slate-200 rounded-lg px-3 py-2 focus:ring-2 focus:ring-brand-navy focus:outline-none"
        value={value}
        type={type}
        min={min}
        step={step}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}
