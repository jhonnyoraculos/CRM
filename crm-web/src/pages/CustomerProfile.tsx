import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  addCustomerNote,
  deleteCustomerNote,
  getActivities,
  getCustomerById,
  getCustomerNotes,
  getCustomerTimeline,
  getSales,
  type Activity,
  type Customer,
  type CustomerNote,
  type CustomerTimelineEvent,
  type Sale,
} from "../services/crmStore";
import { formatCurrency, formatDate } from "../utils/formatters";

export function CustomerProfile() {
  const { id } = useParams();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [sales, setSales] = useState<Sale[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [timeline, setTimeline] = useState<CustomerTimelineEvent[]>([]);
  const [notes, setNotes] = useState<CustomerNote[]>([]);
  const [noteInput, setNoteInput] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = async () => {
    if (!id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");
    try {
      const [customerResult, salesResult, activitiesResult, timelineResult, notesResult] =
        await Promise.all([
          getCustomerById(id),
          getSales(),
          getActivities(),
          getCustomerTimeline(id),
          getCustomerNotes(id),
        ]);
      setCustomer(customerResult);
      setSales(salesResult);
      setActivities(activitiesResult);
      setTimeline(timelineResult);
      setNotes(notesResult);
    } catch (requestError) {
      setCustomer(null);
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Falha ao carregar perfil do cliente",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [id]);

  const customerSales = useMemo(
    () =>
      sales
        .filter((sale) => sale.customerId === id)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [sales, id],
  );

  const customerActivities = useMemo(
    () =>
      activities
        .filter((activity) => activity.customerId === id)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [activities, id],
  );

  const totalValue = customerSales.reduce((sum, sale) => sum + sale.amount, 0);
  const avgTicket = customerSales.length > 0 ? totalValue / customerSales.length : 0;
  const lastSale = customerSales[0];
  const firstSale = customerSales[customerSales.length - 1];

  const topItems = useMemo(() => {
    const freq: Record<string, number> = {};
    customerSales.forEach((sale) => {
      (sale.items ?? []).forEach((item) => {
        freq[item] = (freq[item] ?? 0) + 1;
      });
    });
    return Object.entries(freq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => `${name} (${count}x)`);
  }, [customerSales]);

  const handleAddNote = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!id || noteInput.trim().length < 3) return;
    setSavingNote(true);
    try {
      const created = await addCustomerNote(id, noteInput.trim());
      setNotes((prev) => [created, ...prev]);
      const timelineUpdated = await getCustomerTimeline(id);
      setTimeline(timelineUpdated);
      setNoteInput("");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Nao foi possivel adicionar observacao",
      );
    } finally {
      setSavingNote(false);
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    if (!id || !window.confirm("Excluir observacao?")) return;
    try {
      await deleteCustomerNote(id, noteId);
      setNotes((prev) => prev.filter((item) => item.id !== noteId));
      const timelineUpdated = await getCustomerTimeline(id);
      setTimeline(timelineUpdated);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Nao foi possivel excluir observacao",
      );
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-6 text-sm text-slate-500">
        Carregando perfil do cliente...
      </div>
    );
  }

  if (!customer) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-6">
        <h2 className="text-lg font-semibold text-slate-900">Cliente nao encontrado</h2>
        <p className="text-sm text-slate-500 mt-1">
          {error || "O cliente solicitado nao existe mais."}
        </p>
        <Link
          to="/clientes"
          className="inline-flex mt-4 text-sm font-semibold text-brand-navy hover:underline"
        >
          Voltar para clientes
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-slate-500">Perfil do cliente</p>
          <h2 className="text-2xl font-semibold text-slate-900">{customer.name}</h2>
        </div>
        <Link to="/clientes" className="text-sm font-semibold text-brand-navy hover:underline">
          Voltar
        </Link>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-6 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide">Contato</h3>
            <div className="text-base font-semibold text-slate-900 mt-2">{customer.name}</div>
            <div className="text-sm text-slate-600">{customer.email}</div>
            <div className="text-sm text-slate-600">{customer.phone}</div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-slate-500">Total de vendas</p>
              <p className="text-lg font-semibold text-slate-900">{customerSales.length}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Valor total</p>
              <p className="text-lg font-semibold text-slate-900">{formatCurrency(totalValue)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Ticket medio</p>
              <p className="text-lg font-semibold text-slate-900">{formatCurrency(avgTicket || 0)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Ultima compra</p>
              <p className="text-sm font-semibold text-slate-900">
                {lastSale ? formatDate(lastSale.date) : "-"}
              </p>
            </div>
          </div>

          <div>
            <p className="text-xs text-slate-500">Primeira compra</p>
            <p className="text-sm font-semibold text-slate-900">
              {firstSale ? formatDate(firstSale.date) : "-"}
            </p>
          </div>
        </div>

        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl shadow-sm p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-sm text-slate-500">Historico</p>
              <h3 className="text-lg font-semibold text-slate-900">Vendas do cliente</h3>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="pb-2">Data</th>
                  <th className="pb-2">Valor</th>
                  <th className="pb-2">Status</th>
                  <th className="pb-2">Etapa</th>
                  <th className="pb-2">Itens</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {customerSales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-slate-50">
                    <td className="py-3">{formatDate(sale.date)}</td>
                    <td className="py-3 font-semibold">{formatCurrency(sale.amount)}</td>
                    <td className="py-3">
                      <span className="inline-flex px-2 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                        {sale.status}
                      </span>
                    </td>
                    <td className="py-3 text-xs text-slate-600">
                      {sale.stageName ?? sale.stageId ?? "-"}
                    </td>
                    <td className="py-3 text-xs text-slate-600">
                      {(sale.items ?? []).length > 0 ? sale.items?.join(", ") : "-"}
                    </td>
                  </tr>
                ))}
                {customerSales.length === 0 && (
                  <tr>
                    <td className="py-4 text-sm text-slate-500" colSpan={5}>
                      Nenhuma venda registrada ainda.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-sm text-slate-500">Preferencias</p>
              <h3 className="text-lg font-semibold text-slate-900">Itens mais comprados</h3>
            </div>
          </div>
          <div className="space-y-2 text-sm text-slate-700">
            {topItems.length > 0 ? (
              topItems.map((item) => (
                <div key={item} className="border border-slate-100 rounded-lg px-3 py-2">
                  {item}
                </div>
              ))
            ) : (
              <p className="text-sm text-slate-500">Sem itens registrados ainda.</p>
            )}
          </div>
        </div>

        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl shadow-sm p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-sm text-slate-500">Agenda</p>
              <h3 className="text-lg font-semibold text-slate-900">Atividades relacionadas</h3>
            </div>
          </div>
          <div className="space-y-3">
            {customerActivities.map((activity: Activity) => (
              <div key={activity.id} className="border border-slate-100 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-800">{activity.type}</span>
                  <span className="text-xs text-slate-500">{formatDate(activity.date)}</span>
                </div>
                {activity.notes && <p className="text-xs text-slate-500 mt-1">{activity.notes}</p>}
              </div>
            ))}
            {customerActivities.length === 0 && (
              <p className="text-sm text-slate-500">Nenhuma atividade registrada para este cliente.</p>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[2fr_1fr] gap-6">
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-6">
          <div className="mb-4">
            <p className="text-sm text-slate-500">Timeline 360</p>
            <h3 className="text-lg font-semibold text-slate-900">Linha do tempo completa</h3>
          </div>
          <div className="space-y-3 max-h-[28rem] overflow-y-auto pr-1">
            {timeline.map((event) => (
              <div key={event.id} className="rounded-lg border border-slate-200 p-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-sm font-semibold text-slate-900">{event.title}</div>
                  <div className="text-xs text-slate-500">{formatDate(event.date)}</div>
                </div>
                <div className="mt-1 text-xs uppercase tracking-wide text-slate-500">
                  {event.type}
                  {event.status ? ` | ${event.status}` : ""}
                </div>
                {event.description && (
                  <p className="text-sm text-slate-600 mt-2">{event.description}</p>
                )}
                {typeof event.amount === "number" && (
                  <div className="text-sm font-semibold text-slate-800 mt-2">
                    {formatCurrency(event.amount)}
                  </div>
                )}
              </div>
            ))}
            {timeline.length === 0 && (
              <p className="text-sm text-slate-500">Sem eventos para exibir no momento.</p>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-6 space-y-4 h-fit">
          <div>
            <p className="text-sm text-slate-500">Observacoes internas</p>
            <h3 className="text-lg font-semibold text-slate-900">Contexto comercial</h3>
          </div>

          <form onSubmit={handleAddNote} className="space-y-2">
            <textarea
              value={noteInput}
              onChange={(event) => setNoteInput(event.target.value)}
              rows={4}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              placeholder="Registre contexto, objeções e combinados com o cliente..."
              required
            />
            <button
              type="submit"
              disabled={savingNote}
              className="w-full rounded-lg bg-brand-navy hover:bg-brand-navy-light px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              {savingNote ? "Salvando..." : "Adicionar observacao"}
            </button>
          </form>

          <div className="space-y-2 max-h-[16rem] overflow-y-auto pr-1">
            {notes.map((note) => (
              <div key={note.id} className="rounded-lg border border-slate-200 px-3 py-2">
                <p className="text-sm text-slate-700 whitespace-pre-wrap">{note.note}</p>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-xs text-slate-500">{formatDate(note.createdAt)}</span>
                  <button
                    onClick={() => handleDeleteNote(note.id)}
                    className="text-xs text-red-600 hover:underline"
                  >
                    Excluir
                  </button>
                </div>
              </div>
            ))}
            {notes.length === 0 && (
              <p className="text-sm text-slate-500">Nenhuma observacao registrada.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
