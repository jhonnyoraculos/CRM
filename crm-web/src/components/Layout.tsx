import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { AssistantBot } from "./AssistantBot";
import { GlobalSearch } from "./GlobalSearch";
import { resetData, type Seller } from "../services/crmStore";

type LayoutProps = {
  user: Seller;
  onLogout: () => void;
};

export function Layout({ user, onLogout }: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [avatarBroken, setAvatarBroken] = useState(false);
  const location = useLocation();

  const isAdmin = user.role === "admin";
  const menu = [
    { label: "Dashboard", path: "/" },
    { label: "Vendas", path: "/vendas" },
    { label: "Propostas", path: "/propostas" },
    { label: "Clientes", path: "/clientes" },
    { label: "Agenda", path: "/agenda" },
    { label: "Perfil", path: "/perfil" },
    ...(isAdmin ? [{ label: "Vendedores", path: "/vendedores" }] : []),
    ...(isAdmin ? [{ label: "Metas", path: "/metas" }] : []),
  ];
  const displayName = user.nickname?.trim() || user.name;
  const initials = displayName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase())
    .slice(0, 2)
    .join("") || "U";

  const activePage =
    location.pathname === "/"
      ? "Dashboard"
      : menu.find((item) => item.path !== "/" && location.pathname.startsWith(item.path))
          ?.label ?? "Painel";

  useEffect(() => {
    setSearchOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    setAvatarBroken(false);
  }, [user.avatarUrl]);

  const handleReset = async () => {
    const confirmed = window.confirm("Resetar base de dados e recarregar os exemplos?");
    if (!confirmed) return;

    setResetting(true);
    try {
      await resetData();
      window.location.reload();
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : "Falha no reset";
      window.alert(message);
    } finally {
      setResetting(false);
    }
  };

  const Sidebar = (
    <aside className="relative z-10 overflow-hidden w-full min-h-[calc(100vh-4rem)] bg-white/20 backdrop-blur-xl text-white border border-white/30 p-6 flex flex-col gap-8 shadow-xl rounded-3xl">
      <div className="absolute -top-10 -left-16 h-36 w-36 bg-gradient-to-br from-brand-red to-brand-navy opacity-70 blur-3xl" />
      <div className="absolute bottom-0 right-0 h-32 w-32 bg-gradient-to-tr from-brand-navy to-brand-navy-light opacity-70 blur-3xl" />

      <div className="flex flex-col items-center text-center gap-2 relative z-10">
        <img
          src="/logo-jr.png"
          alt="JR Ferragens & Madeiras"
          className="h-14 w-14 rounded-lg border border-slate-200 bg-white object-contain"
        />
        <div className="leading-tight">
          <div className="text-xs uppercase tracking-[0.25em] text-brand-red font-semibold">
            JR Ferragens & Madeiras
          </div>
          <div className="text-2xl font-bold text-brand-navy leading-none mt-1">CRM</div>
          <p className="text-sm text-brand-navy/90 mt-1 leading-snug">Fluxo leve para vendedores</p>
        </div>
      </div>

      <nav className="flex flex-col gap-2 relative z-10">
        {menu.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) =>
              [
                "px-3 py-2 rounded-lg font-semibold transition-colors border",
                isActive
                  ? "bg-white text-brand-navy border-white shadow-sm"
                  : "text-brand-navy border-transparent hover:bg-white/30",
              ].join(" ")
            }
            end={item.path === "/"}
            onClick={() => setMobileMenuOpen(false)}
          >
            {item.label}
          </NavLink>
        ))}
      </nav>
    </aside>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex text-slate-800 relative pt-16">
      <div
        className={`hidden md:block transition-all duration-300 overflow-visible min-h-[calc(100vh-4rem)] md:px-3 md:pt-3 md:pb-6 ${
          collapsed ? "md:w-0" : "md:w-64"
        }`}
      >
        <div
          className={`${collapsed ? "opacity-0 pointer-events-none" : "opacity-100"} transition-opacity duration-200`}
        >
          {Sidebar}
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 bg-black/30 md:hidden" onClick={() => setMobileMenuOpen(false)}>
          <div
            className="absolute left-0 top-0 h-full w-64 bg-white shadow-xl rounded-r-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            {Sidebar}
          </div>
        </div>
      )}

      <div className="flex-1 flex flex-col">
        <header className="h-16 bg-brand-navy text-white px-4 md:px-6 flex items-center justify-between fixed top-0 left-0 right-0 z-10 shadow-sm">
          <div className="flex items-center gap-3">
            <button
              className="md:hidden inline-flex items-center justify-center h-10 w-10 rounded-md border border-white/30 text-white"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Abrir menu"
            >
              |||
            </button>

            <div className="flex items-center gap-2">
              <button
                className="hidden md:inline-flex items-center justify-center h-10 w-10 rounded-md border border-white/30 text-white"
                onClick={() => setCollapsed((prev) => !prev)}
                aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
              >
                {collapsed ? ">>" : "<<"}
              </button>
              <p className="text-sm text-brand-sand">Visao atual</p>
              <h1 className="text-xl font-semibold text-white">{activePage}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setSearchOpen((prev) => !prev)}
              className="md:hidden inline-flex items-center justify-center h-10 px-3 rounded-md border border-white/30 text-white text-xs font-semibold"
              aria-label="Buscar"
            >
              Buscar
            </button>

            <div className="hidden lg:block w-72">
              <GlobalSearch />
            </div>

            {isAdmin && (
              <button
                onClick={handleReset}
                disabled={resetting}
                className="hidden sm:inline-flex items-center rounded-lg border border-white/30 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10 transition disabled:opacity-60"
              >
                {resetting ? "Resetando..." : "Resetar dados"}
              </button>
            )}

            <div className="h-9 w-9 rounded-full overflow-hidden border border-white/30 bg-white/15 flex items-center justify-center text-xs font-semibold">
              {user.avatarUrl && !avatarBroken ? (
                <img
                  src={user.avatarUrl}
                  alt={displayName}
                  className="h-full w-full object-cover"
                  onError={() => setAvatarBroken(true)}
                />
              ) : (
                <span>{initials}</span>
              )}
            </div>

            <div className="text-right">
              <div className="text-sm font-semibold text-white">{displayName}</div>
              <div className="text-xs text-brand-sand">{user.email}</div>
            </div>

            <button
              onClick={onLogout}
              className="px-3 py-2 rounded-md text-sm font-semibold text-brand-red border border-white bg-white hover:bg-brand-sand transition"
            >
              Sair
            </button>
          </div>
        </header>

        {searchOpen && (
          <div className="fixed top-16 left-0 right-0 z-20 md:hidden px-4">
            <div className="bg-brand-navy border-t border-white/20 px-3 py-3 shadow-lg rounded-b-lg">
              <GlobalSearch />
            </div>
          </div>
        )}

        <main className="p-4 md:p-6 flex-1 relative pt-16">
          <Outlet />
        </main>
      </div>

      <AssistantBot />
    </div>
  );
}
