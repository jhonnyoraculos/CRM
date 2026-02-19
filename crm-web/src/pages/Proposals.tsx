import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import {
  addProposal,
  deleteProposal,
  getCustomers,
  getProposals,
  getSellers,
  updateProposal,
  type Customer,
  type Proposal,
  type ProposalStatus,
  type Seller,
} from "../services/crmStore";
import { formatCurrency, formatDate } from "../utils/formatters";

type ProposalForm = {
  customerId: string;
  sellerId: string;
  title: string;
  status: ProposalStatus;
  validUntil: string;
  discount: string;
  margin: string;
  notes: string;
  itemsText: string;
};

const emptyForm: ProposalForm = {
  customerId: "",
  sellerId: "",
  title: "",
  status: "Rascunho",
  validUntil: "",
  discount: "0",
  margin: "0",
  notes: "",
  itemsText: "",
};

export function Proposals() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [form, setForm] = useState<ProposalForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const sellerPromise = isAdmin ? getSellers() : Promise.resolve([] as Seller[]);
      const [customerList, proposalList, sellerList] = await Promise.all([
        getCustomers(),
        getProposals(),
        sellerPromise,
      ]);
      setCustomers(customerList);
      setProposals(proposalList);
      setSellers(sellerList);

      if (customerList.length > 0 && !form.customerId) {
        setForm((prev) => ({ ...prev, customerId: customerList[0].id }));
      }
      if (isAdmin && sellerList.length > 0 && !form.sellerId) {
        setForm((prev) => ({ ...prev, sellerId: sellerList[0].id }));
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Falha ao carregar propostas",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  const customerNameById = useMemo(
    () => Object.fromEntries(customers.map((customer) => [customer.id, customer.name])),
    [customers],
  );
  const sellerNameById = useMemo(
    () =>
      Object.fromEntries(
        sellers.map((seller) => [seller.id, seller.nickname ?? seller.name]),
      ),
    [sellers],
  );

  const parseItems = (itemsText: string) => {
    return itemsText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [nameRaw, quantityRaw, unitPriceRaw] = line.split(";");
        return {
          name: (nameRaw ?? "").trim(),
          quantity: Number((quantityRaw ?? "").replace(",", ".")),
          unitPrice: Number((unitPriceRaw ?? "").replace(",", ".")),
        };
      })
      .filter((item) => item.name.length > 0 && item.quantity > 0 && item.unitPrice >= 0);
  };

  const toItemsText = (proposal: Proposal) =>
    proposal.items
      .map((item) => `${item.name};${item.quantity};${item.unitPrice}`)
      .join("\n");

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      const items = parseItems(form.itemsText);
      if (items.length === 0) {
        throw new Error("Informe ao menos 1 item no formato: nome;quantidade;preco");
      }

      const payload = {
        customerId: form.customerId,
        sellerId: isAdmin && form.sellerId ? form.sellerId : undefined,
        title: form.title,
        status: form.status,
        validUntil: form.validUntil
          ? new Date(`${form.validUntil}T00:00:00`).toISOString()
          : undefined,
        discount: Number(form.discount || 0),
        margin: Number(form.margin || 0),
        notes: form.notes || undefined,
        items,
      };

      if (editingId) {
        const updated = await updateProposal(editingId, payload);
        setProposals((prev) =>
          prev.map((proposal) => (proposal.id === editingId ? updated : proposal)),
        );
      } else {
        const created = await addProposal(payload);
        setProposals((prev) => [created, ...prev]);
      }

      setEditingId(null);
      setForm({
        ...emptyForm,
        customerId: customers[0]?.id ?? "",
        sellerId: isAdmin ? sellers[0]?.id ?? "" : "",
      });
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Nao foi possivel salvar proposta",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (proposal: Proposal) => {
    setEditingId(proposal.id);
    setForm({
      customerId: proposal.customerId,
      sellerId: proposal.sellerId ?? "",
      title: proposal.title,
      status: proposal.status,
      validUntil: proposal.validUntil ? proposal.validUntil.slice(0, 10) : "",
      discount: String(proposal.discount),
      margin: String(proposal.margin),
      notes: proposal.notes ?? "",
      itemsText: toItemsText(proposal),
    });
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Excluir proposta?")) return;
    try {
      await deleteProposal(id);
      setProposals((prev) => prev.filter((proposal) => proposal.id !== id));
      if (editingId === id) {
        setEditingId(null);
        setForm(emptyForm);
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Nao foi possivel excluir proposta",
      );
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[1.8fr_1fr] gap-6">
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm">
        <div className="p-6 border-b border-slate-100 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Propostas comerciais</h2>
            <p className="text-sm text-slate-500">
              Orcamentos com itens, desconto, margem e aprovacao.
            </p>
            {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
          </div>
          <button
            onClick={loadData}
            disabled={loading}
            className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
          >
            {loading ? "Atualizando..." : "Atualizar"}
          </button>
        </div>

        <div className="overflow-x-auto p-6">
          <table className="w-full border-collapse">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="pb-2">Titulo</th>
                <th className="pb-2">Cliente</th>
                {isAdmin && <th className="pb-2">Vendedor</th>}
                <th className="pb-2">Status</th>
                <th className="pb-2">Total</th>
                <th className="pb-2">Validade</th>
                <th className="pb-2">Acoes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {proposals.map((proposal) => (
                <tr key={proposal.id} className="hover:bg-slate-50">
                  <td className="py-3">
                    <div className="font-semibold text-slate-900">{proposal.title}</div>
                    <div className="text-xs text-slate-500">
                      Atualizada em {formatDate(proposal.updatedAt)}
                    </div>
                  </td>
                  <td className="py-3">{customerNameById[proposal.customerId] ?? proposal.customerId}</td>
                  {isAdmin && (
                    <td className="py-3">
                      {proposal.sellerId
                        ? sellerNameById[proposal.sellerId] ?? proposal.sellerId
                        : "-"}
                    </td>
                  )}
                  <td className="py-3">
                    <span className="inline-flex px-2 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700">
                      {proposal.status}
                    </span>
                  </td>
                  <td className="py-3 font-semibold">{formatCurrency(proposal.total)}</td>
                  <td className="py-3">
                    {proposal.validUntil ? formatDate(proposal.validUntil) : "-"}
                  </td>
                  <td className="py-3">
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleEdit(proposal)}
                        className="border border-slate-200 rounded-md px-2 py-1 text-xs text-slate-700 hover:bg-slate-100"
                      >
                        Editar
                      </button>
                      <button
                        onClick={() => handleDelete(proposal.id)}
                        className="border border-red-200 rounded-md px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                      >
                        Excluir
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {proposals.length === 0 && !loading && (
                <tr>
                  <td className="py-4 text-sm text-slate-500" colSpan={isAdmin ? 7 : 6}>
                    Nenhuma proposta registrada.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl shadow-sm p-6 space-y-4 h-fit"
      >
        <div>
          <h3 className="text-lg font-semibold text-slate-900">
            {editingId ? "Editar proposta" : "Nova proposta"}
          </h3>
          <p className="text-sm text-slate-500">
            Itens por linha: <span className="font-mono">nome;quantidade;preco</span>
          </p>
        </div>

        <div className="space-y-2">
          <label className="text-sm text-slate-700 font-medium">Cliente</label>
          <select
            value={form.customerId}
            onChange={(event) => setForm((prev) => ({ ...prev, customerId: event.target.value }))}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          >
            {customers.map((customer) => (
              <option key={customer.id} value={customer.id}>
                {customer.name}
              </option>
            ))}
          </select>
        </div>

        {isAdmin && (
          <div className="space-y-2">
            <label className="text-sm text-slate-700 font-medium">Vendedor</label>
            <select
              value={form.sellerId}
              onChange={(event) => setForm((prev) => ({ ...prev, sellerId: event.target.value }))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              {sellers.map((seller) => (
                <option key={seller.id} value={seller.id}>
                  {seller.nickname ?? seller.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="space-y-2">
          <label className="text-sm text-slate-700 font-medium">Titulo</label>
          <input
            value={form.title}
            onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            placeholder="Ex: Orcamento reposicao MDF"
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <label className="text-sm text-slate-700 font-medium">Status</label>
            <select
              value={form.status}
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  status: event.target.value as ProposalStatus,
                }))
              }
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="Rascunho">Rascunho</option>
              <option value="Enviada">Enviada</option>
              <option value="Aprovada">Aprovada</option>
              <option value="Recusada">Recusada</option>
            </select>
          </div>
          <div className="space-y-2">
            <label className="text-sm text-slate-700 font-medium">Validade</label>
            <input
              type="date"
              value={form.validUntil}
              onChange={(event) => setForm((prev) => ({ ...prev, validUntil: event.target.value }))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <label className="text-sm text-slate-700 font-medium">Desconto (R$)</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.discount}
              onChange={(event) => setForm((prev) => ({ ...prev, discount: event.target.value }))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm text-slate-700 font-medium">Margem (%)</label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={form.margin}
              onChange={(event) => setForm((prev) => ({ ...prev, margin: event.target.value }))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-sm text-slate-700 font-medium">Itens</label>
          <textarea
            value={form.itemsText}
            onChange={(event) => setForm((prev) => ({ ...prev, itemsText: event.target.value }))}
            rows={6}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            placeholder={"MDF branco 15mm;40;120\nFerragem corredica;80;18"}
            required
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm text-slate-700 font-medium">Observacoes</label>
          <textarea
            value={form.notes}
            onChange={(event) => setForm((prev) => ({ ...prev, notes: event.target.value }))}
            rows={3}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            placeholder="Contexto comercial da proposta..."
          />
        </div>

        <div className="flex gap-2">
          <button
            type="submit"
            disabled={saving}
            className="flex-1 rounded-lg bg-brand-red hover:bg-brand-red-dark px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? "Salvando..." : editingId ? "Salvar alteracoes" : "Criar proposta"}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setForm({
                  ...emptyForm,
                  customerId: customers[0]?.id ?? "",
                  sellerId: isAdmin ? sellers[0]?.id ?? "" : "",
                });
              }}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              Cancelar
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
