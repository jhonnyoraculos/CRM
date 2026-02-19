import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  addCustomer,
  deleteCustomer,
  getCustomers,
  updateCustomer,
  type Customer,
} from "../services/crmStore";

export function Customers() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
  });
  const [error, setError] = useState("");

  const loadCustomers = async () => {
    try {
      setCustomers(await getCustomers());
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Falha ao carregar clientes");
    }
  };

  useEffect(() => {
    loadCustomers();
  }, []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");

    try {
      if (editingId) {
        const updated = await updateCustomer(editingId, form);
        setCustomers((prev) =>
          prev.map((customer) => (customer.id === updated.id ? updated : customer)),
        );
        setEditingId(null);
      } else {
        const created = await addCustomer(form);
        setCustomers((prev) => [created, ...prev]);
      }
      setForm({ name: "", email: "", phone: "" });
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Falha ao salvar cliente");
    }
  };

  const startEdit = (customer: Customer) => {
    setEditingId(customer.id);
    setForm({
      name: customer.name,
      email: customer.email,
      phone: customer.phone,
    });
  };

  const removeCustomer = async (id: string) => {
    const confirmed = window.confirm(
      "Excluir este cliente? As vendas e atividades associadas tambem serao removidas.",
    );
    if (!confirmed) return;
    setError("");
    try {
      await deleteCustomer(id);
      setCustomers((prev) => prev.filter((customer) => customer.id !== id));
      if (editingId === id) {
        setEditingId(null);
        setForm({ name: "", email: "", phone: "" });
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Falha ao excluir cliente");
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
      <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl shadow-sm">
        <div className="p-6 border-b border-slate-100">
          <h2 className="text-lg font-semibold text-slate-900">Clientes</h2>
          <p className="text-sm text-slate-500">
            Base de clientes conectada ao banco de dados.
          </p>
          {error && (
            <p className="mt-2 text-sm text-red-600">{error}</p>
          )}
        </div>

        <div className="divide-y divide-slate-100">
          {customers.map((customer) => (
            <div
              key={customer.id}
              className="p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-slate-50"
            >
              <div>
                <div className="text-base font-semibold text-slate-900">
                  {customer.name}
                </div>
                <div className="text-sm text-slate-600">
                  {customer.email}
                </div>
              </div>
              <div className="text-sm text-slate-500">{customer.phone}</div>
              <div className="flex gap-2">
                <Link
                  to={`/clientes/${customer.id}`}
                  className="text-xs px-3 py-1.5 rounded-md border border-brand-navy/30 text-brand-navy hover:bg-brand-navy/10"
                >
                  Ver perfil
                </Link>
                <button
                  onClick={() => startEdit(customer)}
                  className="text-xs px-3 py-1.5 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100"
                >
                  Editar
                </button>
                <button
                  onClick={() => removeCustomer(customer.id)}
                  className="text-xs px-3 py-1.5 rounded-md border border-red-200 text-red-700 hover:bg-red-50"
                >
                  Excluir
                </button>
              </div>
            </div>
          ))}
          {customers.length === 0 && (
            <div className="p-6 text-sm text-slate-500">
              Nenhum cliente cadastrado ainda.
            </div>
          )}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-6 h-fit">
        <h3 className="text-lg font-semibold text-slate-900">
          {editingId ? "Editar cliente" : "Novo cliente"}
        </h3>
        <p className="text-sm text-slate-500 mb-4">
          {editingId
            ? "Atualize os dados do cliente."
            : "Adicione um contato para usar no CRM."}
        </p>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="space-y-1">
            <label className="text-sm font-medium text-slate-700">Nome</label>
            <input
              required
              value={form.name}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, name: event.target.value }))
              }
              className="w-full border border-slate-200 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              placeholder="Empresa Exemplo"
            />
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium text-slate-700">E-mail</label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, email: event.target.value }))
              }
              className="w-full border border-slate-200 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              placeholder="contato@cliente.com"
            />
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium text-slate-700">Telefone</label>
            <input
              required
              value={form.phone}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, phone: event.target.value }))
              }
              className="w-full border border-slate-200 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              placeholder="(11) 99999-0000"
            />
          </div>

          <button
            type="submit"
            className="w-full bg-brand-navy hover:bg-brand-navy-light transition text-white font-semibold py-3 rounded-lg shadow-lg shadow-brand-navy/25"
          >
            {editingId ? "Salvar alteracoes" : "Salvar cliente"}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setForm({ name: "", email: "", phone: "" });
              }}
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
