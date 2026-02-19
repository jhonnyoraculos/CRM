import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { Agenda } from "./pages/Agenda";
import { CustomerProfile } from "./pages/CustomerProfile";
import { Customers } from "./pages/Customers";
import { Dashboard } from "./pages/Dashboard";
import { Goals } from "./pages/Goals";
import { Login } from "./pages/Login";
import { Profile } from "./pages/Profile";
import { Proposals } from "./pages/Proposals";
import { Sales } from "./pages/Sales";
import { Sellers } from "./pages/Sellers";

function ProtectedLayout() {
  const { user, logout, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen grid place-items-center bg-slate-100 text-slate-600">
        Carregando...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <Layout user={user} onLogout={logout} />;
}

function AdminOnly({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen grid place-items-center bg-slate-100 text-slate-600">
        Carregando...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.role !== "admin") {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />

          <Route element={<ProtectedLayout />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/vendas" element={<Sales />} />
            <Route path="/propostas" element={<Proposals />} />
            <Route path="/clientes" element={<Customers />} />
            <Route path="/clientes/:id" element={<CustomerProfile />} />
            <Route path="/agenda" element={<Agenda />} />
            <Route path="/perfil" element={<Profile />} />
            <Route
              path="/vendedores"
              element={
                <AdminOnly>
                  <Sellers />
                </AdminOnly>
              }
            />
            <Route
              path="/metas"
              element={
                <AdminOnly>
                  <Goals />
                </AdminOnly>
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
