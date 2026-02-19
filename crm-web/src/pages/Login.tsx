import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("vendas@empresa.com");
  const [password, setPassword] = useState("123456");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (user) navigate("/", { replace: true });
  }, [user, navigate]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      await login(email, password);
      navigate("/", { replace: true });
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "Falha ao autenticar";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center px-4">
      <div className="bg-white/95 shadow-2xl rounded-2xl max-w-4xl w-full grid grid-cols-1 md:grid-cols-2 overflow-hidden">
        <div className="p-10 bg-slate-900 text-white">
          <p className="text-sm uppercase tracking-[0.3em] text-indigo-300">
            JR Ferragens & Madeiras
          </p>
          <h1 className="text-3xl font-bold mt-4">CRM JR Comercial</h1>
          <p className="text-slate-300 mt-4 leading-relaxed">
            Plataforma de gestao comercial para acompanhar carteira, vendas e metas com seguranca.
          </p>
          <ul className="mt-6 space-y-3 text-slate-200">
            <li className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-indigo-400" />
              Acesso seguro com JWT e controle por perfil
            </li>
            <li className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-indigo-400" />
              Dados centralizados em PostgreSQL
            </li>
            <li className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-indigo-400" />
              Painel com metas, ranking e alertas de performance
            </li>
          </ul>
        </div>

        <form className="p-10 space-y-6" onSubmit={handleSubmit}>
          <div>
            <p className="text-sm text-slate-500">Bem-vindo de volta</p>
            <h2 className="text-2xl font-semibold text-slate-900">
              Acesse sua conta
            </h2>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <label className="block text-sm font-medium text-slate-700">
                E-mail
              </label>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                placeholder="vendedor@empresa.com"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-sm font-medium text-slate-700">
                Senha
              </label>
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                placeholder="********"
              />
              <p className="text-xs text-slate-500">
                Contas seed: admin@empresa.com, vendas@empresa.com, vendas2@empresa.com, vendas3@empresa.com (senha: 123456).
              </p>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-brand-red hover:bg-brand-red-dark transition text-white font-semibold py-3 rounded-lg shadow-lg shadow-brand-red/30 disabled:opacity-60"
          >
            {submitting ? "Entrando..." : "Entrar"}
          </button>
        </form>
      </div>
    </div>
  );
}
