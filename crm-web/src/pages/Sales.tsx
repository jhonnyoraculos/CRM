import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import {
  addPipelineStage,
  deletePipelineStage,
  getCustomers,
  getPipelineStages,
  getSales,
  getSellers,
  reorderPipelineStages,
  updatePipelineStage,
  updateSale,
  type Customer,
  type PipelineStage,
  type Sale,
  type Seller,
} from "../services/crmStore";
import { formatCurrency, formatDate } from "../utils/formatters";

const filterOptions = [
  { value: "today", label: "Hoje" },
  { value: "7", label: "Ultimos 7 dias" },
  { value: "30", label: "Ultimos 30 dias" },
  { value: "month", label: "Mes atual" },
  { value: "year", label: "Ano atual" },
  { value: "all", label: "Todas" },
  { value: "custom", label: "Personalizado" },
];

type StageForm = {
  name: string;
  probability: string;
  isWon: boolean;
  isLost: boolean;
  active: boolean;
};

const emptyStageForm: StageForm = {
  name: "",
  probability: "20",
  isWon: false,
  isLost: false,
  active: true,
};

export function Sales() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [sales, setSales] = useState<Sale[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [stages, setStages] = useState<PipelineStage[]>([]);
  const [filter, setFilter] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingSaleId, setUpdatingSaleId] = useState<string>("");
  const [stageForm, setStageForm] = useState<StageForm>(emptyStageForm);
  const [editingStageId, setEditingStageId] = useState<string | null>(null);
  const [savingStage, setSavingStage] = useState(false);

  const loadData = async () => {
    setError("");
    setLoading(true);
    try {
      const sellerPromise = isAdmin ? getSellers() : Promise.resolve([] as Seller[]);
      const [customerList, salesList, sellerList, stageList] = await Promise.all([
        getCustomers(),
        getSales(),
        sellerPromise,
        getPipelineStages(),
      ]);
      setCustomers(customerList);
      setSales(salesList);
      setSellers(sellerList);
      setStages([...stageList].sort((a, b) => a.position - b.position));
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Falha ao carregar vendas",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [isAdmin]);

  const getCustomerName = (id: string) =>
    customers.find((customer) => customer.id === id)?.name ?? "Cliente";

  const getSellerName = (id?: string) => {
    if (!id) return "-";
    const seller = sellers.find((item) => item.id === id);
    if (!seller) return id;
    return seller.nickname ?? seller.name;
  };

  const range = getRange(filter, startDate, endDate);
  const filteredSales = sales.filter((sale) =>
    isWithinRange(new Date(sale.date), range.start, range.end),
  );
  const hiddenSales = sales.filter(
    (sale) => !isWithinRange(new Date(sale.date), range.start, range.end),
  );

  const stageStats = useMemo(() => {
    const grouped = new Map<string, Sale[]>();

    filteredSales.forEach((sale) => {
      const fallbackId = statusToStageId(sale.status);
      const key = sale.stageId ?? fallbackId;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key)?.push(sale);
    });

    return stages.map((stage) => {
      const rows = grouped.get(stage.id) ?? [];
      const total = rows.reduce((sum, sale) => sum + sale.amount, 0);
      return {
        stage,
        count: rows.length,
        total,
      };
    });
  }, [filteredSales, stages]);

  const handleMoveSaleStage = async (sale: Sale, stageId: string) => {
    if (!isAdmin) return;
    setUpdatingSaleId(sale.id);
    setError("");
    try {
      const updated = await updateSale(sale.id, { stageId });
      setSales((prev) => prev.map((row) => (row.id === sale.id ? updated : row)));
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Nao foi possivel mover venda no funil",
      );
    } finally {
      setUpdatingSaleId("");
    }
  };

  const handleEditStage = (stage: PipelineStage) => {
    setEditingStageId(stage.id);
    setStageForm({
      name: stage.name,
      probability: String(stage.probability),
      isWon: stage.isWon,
      isLost: stage.isLost,
      active: stage.active,
    });
  };

  const resetStageForm = () => {
    setEditingStageId(null);
    setStageForm(emptyStageForm);
  };

  const handleSubmitStage = async (event: React.FormEvent) => {
    event.preventDefault();
    setSavingStage(true);
    setError("");
    try {
      const payload = {
        name: stageForm.name,
        probability: Number(stageForm.probability),
        isWon: stageForm.isWon,
        isLost: stageForm.isLost,
        active: stageForm.active,
      };

      if (editingStageId) {
        await updatePipelineStage(editingStageId, payload);
      } else {
        await addPipelineStage(payload);
      }

      const stageList = await getPipelineStages();
      setStages([...stageList].sort((a, b) => a.position - b.position));
      resetStageForm();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Nao foi possivel salvar etapa do funil",
      );
    } finally {
      setSavingStage(false);
    }
  };

  const handleDeleteStage = async (stageId: string) => {
    if (!window.confirm("Excluir etapa do funil?")) return;
    try {
      await deletePipelineStage(stageId);
      const stageList = await getPipelineStages();
      setStages([...stageList].sort((a, b) => a.position - b.position));
      if (editingStageId === stageId) resetStageForm();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Nao foi possivel excluir etapa",
      );
    }
  };

  const handleReorderStage = async (stageId: string, direction: "up" | "down") => {
    const ordered = [...stages].sort((a, b) => a.position - b.position);
    const index = ordered.findIndex((stage) => stage.id === stageId);
    if (index === -1) return;
    const target = direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= ordered.length) return;

    const swap = ordered[index];
    ordered[index] = ordered[target];
    ordered[target] = swap;

    try {
      const updated = await reorderPipelineStages(ordered.map((stage) => stage.id));
      setStages([...updated].sort((a, b) => a.position - b.position));
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Nao foi possivel reordenar etapas",
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm">
        <div className="p-6 border-b border-slate-100 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Vendas registradas</h2>
            <p className="text-sm text-slate-500">
              Funil real com etapa, probabilidade e previsao de fechamento.
            </p>
            {error && <p className="text-sm text-red-600 mt-1">{error}</p>}
          </div>
          <div className="flex items-center gap-2 text-sm flex-wrap">
            <label className="text-slate-600">Periodo</label>
            <select
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              className="border border-slate-200 rounded-lg px-2 py-1 text-sm"
            >
              {filterOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            {filter === "custom" && (
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="border border-slate-200 rounded-lg px-2 py-1 text-sm"
                />
                <span className="text-slate-500">ate</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="border border-slate-200 rounded-lg px-2 py-1 text-sm"
                />
              </div>
            )}
            <button
              onClick={loadData}
              disabled={loading}
              className="border border-slate-200 rounded-lg px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
            >
              {loading ? "Atualizando..." : "Atualizar"}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3 p-6 border-b border-slate-100">
          {stageStats.map(({ stage, count, total }) => (
            <div key={stage.id} className="rounded-xl border border-slate-200 p-3 bg-slate-50/60">
              <div className="text-xs uppercase tracking-wide text-slate-500">{stage.name}</div>
              <div className="mt-1 text-lg font-semibold text-slate-900">{count} venda(s)</div>
              <div className="text-sm text-slate-600">{formatCurrency(total)}</div>
              <div className="text-xs text-slate-500 mt-1">Prob. base: {stage.probability}%</div>
            </div>
          ))}
        </div>

        {hiddenSales.length > 0 && filter !== "all" && (
          <div className="px-6 py-2 text-xs text-slate-600 border-b border-slate-100 flex items-center justify-between">
            <span>Existem {hiddenSales.length} venda(s) fora do periodo selecionado.</span>
            <button
              onClick={() => setFilter("all")}
              className="text-xs font-semibold text-brand-navy hover:underline"
            >
              Mostrar todas
            </button>
          </div>
        )}

        <div className="overflow-x-auto p-6">
          <table className="w-full border-collapse">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="pb-2">Cliente</th>
                {isAdmin && <th className="pb-2">Vendedor</th>}
                <th className="pb-2">Valor</th>
                <th className="pb-2">Etapa</th>
                <th className="pb-2">Prob.</th>
                <th className="pb-2">Previsao</th>
                <th className="pb-2">Data</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredSales.map((sale) => {
                const stageId = sale.stageId ?? statusToStageId(sale.status);
                const currentStage =
                  stages.find((stage) => stage.id === stageId) ??
                  stages.find((stage) => stage.id === statusToStageId(sale.status));
                const stageName = sale.stageName ?? currentStage?.name ?? sale.status;
                const probability = sale.probability ?? currentStage?.probability ?? 0;

                return (
                  <tr key={sale.id} className="hover:bg-slate-50">
                    <td className="py-3">{getCustomerName(sale.customerId)}</td>
                    {isAdmin && <td className="py-3">{getSellerName(sale.sellerId)}</td>}
                    <td className="py-3 font-semibold">{formatCurrency(sale.amount)}</td>
                    <td className="py-3">
                      {isAdmin ? (
                        <select
                          value={stageId}
                          disabled={updatingSaleId === sale.id}
                          onChange={(event) => handleMoveSaleStage(sale, event.target.value)}
                          className="border border-slate-200 rounded-md px-2 py-1 text-xs"
                        >
                          {stages.map((stage) => (
                            <option key={stage.id} value={stage.id}>
                              {stage.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="inline-flex px-2 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700">
                          {stageName}
                        </span>
                      )}
                    </td>
                    <td className="py-3">{probability}%</td>
                    <td className="py-3">
                      {sale.expectedCloseDate ? formatDate(sale.expectedCloseDate) : "-"}
                    </td>
                    <td className="py-3">{formatDate(sale.date)}</td>
                  </tr>
                );
              })}
              {!loading && filteredSales.length === 0 && (
                <tr>
                  <td className="py-4 text-sm text-slate-500" colSpan={isAdmin ? 7 : 6}>
                    Nenhuma venda no periodo.
                  </td>
                </tr>
              )}
              {loading && (
                <tr>
                  <td className="py-4 text-sm text-slate-500" colSpan={isAdmin ? 7 : 6}>
                    Carregando vendas...
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isAdmin && (
        <div className="grid grid-cols-1 xl:grid-cols-[1.5fr_1fr] gap-6">
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-6">
            <div className="mb-4">
              <h3 className="text-lg font-semibold text-slate-900">Etapas do funil</h3>
              <p className="text-sm text-slate-500">
                Personalize as etapas, probabilidade e ordem do processo comercial.
              </p>
            </div>
            <div className="space-y-3">
              {stages
                .slice()
                .sort((a, b) => a.position - b.position)
                .map((stage, index, ordered) => (
                  <div
                    key={stage.id}
                    className="rounded-lg border border-slate-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">{stage.name}</div>
                      <div className="text-xs text-slate-500">
                        Probabilidade {stage.probability}% | Posicao {stage.position}
                        {stage.isWon ? " | Etapa de ganho" : ""}
                        {stage.isLost ? " | Etapa de perda" : ""}
                        {!stage.active ? " | Inativa" : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleReorderStage(stage.id, "up")}
                        disabled={index === 0}
                        className="rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-700 disabled:opacity-40"
                      >
                        ↑
                      </button>
                      <button
                        onClick={() => handleReorderStage(stage.id, "down")}
                        disabled={index === ordered.length - 1}
                        className="rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-700 disabled:opacity-40"
                      >
                        ↓
                      </button>
                      <button
                        onClick={() => handleEditStage(stage)}
                        className="rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-700 hover:bg-slate-100"
                      >
                        Editar
                      </button>
                      <button
                        onClick={() => handleDeleteStage(stage.id)}
                        className="rounded-md border border-red-200 px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                      >
                        Excluir
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </div>

          <form onSubmit={handleSubmitStage} className="bg-white border border-slate-200 rounded-xl shadow-sm p-6 space-y-4 h-fit">
            <h3 className="text-lg font-semibold text-slate-900">
              {editingStageId ? "Editar etapa" : "Nova etapa"}
            </h3>

            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700">Nome</label>
              <input
                value={stageForm.name}
                onChange={(event) =>
                  setStageForm((prev) => ({ ...prev, name: event.target.value }))
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                placeholder="Ex: Diagnostico"
                required
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700">Probabilidade (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                value={stageForm.probability}
                onChange={(event) =>
                  setStageForm((prev) => ({ ...prev, probability: event.target.value }))
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={stageForm.isWon}
                onChange={(event) =>
                  setStageForm((prev) => ({ ...prev, isWon: event.target.checked }))
                }
              />
              Etapa de ganho (fecha como venda ganha)
            </label>

            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={stageForm.isLost}
                onChange={(event) =>
                  setStageForm((prev) => ({ ...prev, isLost: event.target.checked }))
                }
              />
              Etapa de perda (fecha como venda perdida)
            </label>

            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={stageForm.active}
                onChange={(event) =>
                  setStageForm((prev) => ({ ...prev, active: event.target.checked }))
                }
              />
              Etapa ativa
            </label>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={savingStage}
                className="flex-1 rounded-lg bg-brand-navy hover:bg-brand-navy-light px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {savingStage ? "Salvando..." : editingStageId ? "Salvar etapa" : "Criar etapa"}
              </button>
              {editingStageId && (
                <button
                  type="button"
                  onClick={resetStageForm}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Cancelar
                </button>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function getRange(filter: string, start: string, end: string) {
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  switch (filter) {
    case "today":
      return { start: todayStr, end: todayStr };
    case "7": {
      const date = new Date();
      date.setDate(date.getDate() - 6);
      return { start: date.toISOString().slice(0, 10), end: todayStr };
    }
    case "30": {
      const date = new Date();
      date.setDate(date.getDate() - 29);
      return { start: date.toISOString().slice(0, 10), end: todayStr };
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
    case "all":
      return { start: "", end: "" };
    case "custom":
      return { start: start || todayStr, end: end || todayStr };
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
  const endTime = end ? new Date(end).getTime() + 86399999 : Infinity;
  return time >= startTime && time <= endTime;
}

function statusToStageId(status: Sale["status"]) {
  if (status === "Fechada") return "stg-fechada";
  if (status === "Perdida") return "stg-perdida";
  return "stg-qualificacao";
}
