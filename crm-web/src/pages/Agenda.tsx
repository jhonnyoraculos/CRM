import type { FormEvent } from "react";
import { useEffect, useMemo, useState } from "react";
import {
  addActivity,
  deleteActivity,
  getActivities,
  getCustomers,
  updateActivity,
  type Activity,
  type Customer,
} from "../services/crmStore";
import { formatDate } from "../utils/formatters";

const activityTypes = ["Ligacao", "Visita", "Follow-up", "Proposta"];

export function Agenda() {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    customerId: "",
    type: activityTypes[0],
    date: new Date().toISOString().slice(0, 10),
    notes: "",
  });

  const todayKey = new Date().toISOString().slice(0, 10);

  const loadData = async () => {
    setError("");
    setLoading(true);
    try {
      const [customerList, activityList] = await Promise.all([
        getCustomers(),
        getActivities(),
      ]);
      const orderedActivities = sortByDate(activityList);
      setCustomers(customerList);
      setActivities(orderedActivities);
      setForm((prev) => ({
        ...prev,
        customerId: prev.customerId || customerList[0]?.id || "",
      }));
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Falha ao carregar agenda",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const todayActivities = useMemo(
    () => activities.filter((activity) => activity.date.slice(0, 10) === todayKey),
    [activities, todayKey],
  );

  const resetForm = () => {
    setForm((prev) => ({
      ...prev,
      type: activityTypes[0],
      date: new Date().toISOString().slice(0, 10),
      notes: "",
    }));
    setEditingId(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.customerId) return;

    setSaving(true);
    setError("");
    try {
      const payload = {
        customerId: form.customerId,
        type: form.type,
        date: new Date(form.date).toISOString(),
        notes: form.notes.trim() || undefined,
      };

      if (editingId) {
        const updated = await updateActivity(editingId, payload);
        setActivities((prev) =>
          sortByDate(
            prev.map((activity) => (activity.id === updated.id ? updated : activity)),
          ),
        );
      } else {
        const created = await addActivity(payload);
        setActivities((prev) => sortByDate([created, ...prev]));
      }

      resetForm();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Falha ao salvar atividade",
      );
    } finally {
      setSaving(false);
    }
  };

  const getCustomerName = (id: string) =>
    customers.find((customer) => customer.id === id)?.name ?? "Cliente";

  const startEdit = (activity: Activity) => {
    setEditingId(activity.id);
    setForm({
      customerId: activity.customerId,
      type: activity.type,
      date: new Date(activity.date).toISOString().slice(0, 10),
      notes: activity.notes ?? "",
    });
  };

  const removeActivity = async (id: string) => {
    const confirmed = window.confirm("Excluir esta atividade?");
    if (!confirmed) return;

    setError("");
    try {
      await deleteActivity(id);
      setActivities((prev) => sortByDate(prev.filter((activity) => activity.id !== id)));
      if (editingId === id) {
        resetForm();
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Falha ao excluir atividade",
      );
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
      <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl shadow-sm">
        <div className="p-6 border-b border-slate-100">
          <h2 className="text-lg font-semibold text-slate-900">Agenda</h2>
          <p className="text-sm text-slate-500">
            Controle rapido de visitas, ligacoes e follow-ups.
          </p>
          {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        </div>

        {todayActivities.length > 0 && (
          <div className="mx-6 mt-4 mb-2 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 p-4 flex flex-col gap-2">
            <div className="text-sm font-semibold">
              Hoje ({formatDate(todayKey)}) - voce tem {todayActivities.length} atividade
              {todayActivities.length > 1 ? "s" : ""} para fazer.
            </div>
            <ul className="text-sm list-disc list-inside space-y-1">
              {todayActivities.map((activity) => (
                <li key={activity.id}>
                  <span className="font-semibold">{activity.type}</span> com {" "}
                  {getCustomerName(activity.customerId)}
                  {activity.notes ? ` - ${activity.notes}` : ""}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="divide-y divide-slate-100">
          {loading && (
            <div className="p-6 text-sm text-slate-500">Carregando agenda...</div>
          )}
          {!loading &&
            activities.map((activity) => (
              <div
                key={activity.id}
                className="p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-slate-50"
              >
                <div>
                  <div className="text-sm font-semibold text-slate-900">{activity.type}</div>
                  <div className="text-sm text-slate-600">{getCustomerName(activity.customerId)}</div>
                  {activity.notes && (
                    <p className="text-xs text-slate-500 mt-1">{activity.notes}</p>
                  )}
                </div>
                <div className="text-sm text-slate-500 flex items-center gap-2">
                  {formatDate(activity.date)}
                  {activity.date.slice(0, 10) === todayKey && (
                    <span className="text-xs px-2 py-1 rounded-full bg-amber-100 text-amber-800 font-semibold">
                      Hoje
                    </span>
                  )}
                  <div className="flex gap-2 ml-2">
                    <button
                      onClick={() => startEdit(activity)}
                      className="text-xs px-2 py-1 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100"
                    >
                      Editar
                    </button>
                    <button
                      onClick={() => removeActivity(activity.id)}
                      className="text-xs px-2 py-1 rounded-md border border-red-200 text-red-700 hover:bg-red-50"
                    >
                      Excluir
                    </button>
                  </div>
                </div>
              </div>
            ))}
          {!loading && activities.length === 0 && (
            <div className="p-6 text-sm text-slate-500">Nenhuma atividade agendada.</div>
          )}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-6 h-fit">
        <h3 className="text-lg font-semibold text-slate-900">
          {editingId ? "Editar atividade" : "Nova atividade"}
        </h3>
        <p className="text-sm text-slate-500 mb-4">
          {editingId
            ? "Atualize os dados e salve."
            : "Registre rapidamente o proximo passo com o cliente."}
        </p>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="space-y-1">
            <label className="text-sm font-medium text-slate-700">Cliente</label>
            <select
              required
              value={form.customerId}
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  customerId: event.target.value,
                }))
              }
              className="w-full border border-slate-200 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            >
              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name}
                </option>
              ))}
              {customers.length === 0 && <option value="">Cadastre um cliente primeiro</option>}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium text-slate-700">Tipo</label>
            <select
              value={form.type}
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  type: event.target.value,
                }))
              }
              className="w-full border border-slate-200 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            >
              {activityTypes.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium text-slate-700">Data</label>
            <input
              type="date"
              value={form.date}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, date: event.target.value }))
              }
              className="w-full border border-slate-200 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium text-slate-700">Observacoes</label>
            <textarea
              value={form.notes}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, notes: event.target.value }))
              }
              className="w-full border border-slate-200 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 focus:outline-none min-h-[96px]"
              placeholder="Ex.: detalhes combinados, produtos de interesse..."
            />
          </div>

          <button
            type="submit"
            className="w-full bg-brand-navy hover:bg-brand-navy-light transition text-white font-semibold py-3 rounded-lg shadow-lg shadow-brand-navy/25 disabled:opacity-50"
            disabled={!form.customerId || saving}
          >
            {saving ? "Salvando..." : editingId ? "Salvar alteracoes" : "Adicionar a agenda"}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="w-full border border-slate-200 hover:bg-slate-50 transition text-slate-700 font-semibold py-3 rounded-lg"
            >
              Cancelar edicao
            </button>
          )}
        </form>
      </div>
    </div>
  );
}

function sortByDate(list: Activity[]) {
  return [...list].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
}
