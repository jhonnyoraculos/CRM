import {
  useCallback,
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { Seller } from "../services/crmStore";
import { apiRequest, getAuthToken, setAuthToken } from "../services/http";

type AuthContextValue = {
  user: Seller | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  updateUser: (nextUser: Seller) => void;
};

const USER_KEY = "crm-jr-user";
const LEGACY_USER_KEYS = ["crm-prototipo-user"];

const getStoredUser = () => {
  if (typeof window === "undefined") return null;
  const raw =
    localStorage.getItem(USER_KEY) ??
    LEGACY_USER_KEYS.map((key) => localStorage.getItem(key)).find((value) => Boolean(value)) ??
    null;
  return raw ? (JSON.parse(raw) as Seller) : null;
};

const persistUser = (value: Seller) => {
  localStorage.setItem(USER_KEY, JSON.stringify(value));
  LEGACY_USER_KEYS.forEach((key) => localStorage.removeItem(key));
};

const clearStoredUser = () => {
  localStorage.removeItem(USER_KEY);
  LEGACY_USER_KEYS.forEach((key) => localStorage.removeItem(key));
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<Seller | null>(() => {
    if (typeof window === "undefined") return null;
    if (!getAuthToken()) return null;
    return getStoredUser();
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const bootstrap = async () => {
      const token = getAuthToken();
      if (!token) {
        clearStoredUser();
        setUser(null);
        setLoading(false);
        return;
      }

      try {
        const response = await apiRequest<{ user: Seller }>("/api/auth/me");
        setUser(response.user);
        persistUser(response.user);
      } catch {
        setAuthToken(null);
        clearStoredUser();
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    bootstrap();
  }, []);

  const login = async (email: string, password: string) => {
    const response = await apiRequest<{ token: string; user: Seller }>("/api/auth/login", {
      method: "POST",
      body: { email, password },
    });
    setAuthToken(response.token);
    persistUser(response.user);
    setUser(response.user);
  };

  const logout = () => {
    setAuthToken(null);
    clearStoredUser();
    setUser(null);
  };

  const updateUser = useCallback((nextUser: Seller) => {
    setUser(nextUser);
    persistUser(nextUser);
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      login,
      logout,
      updateUser,
    }),
    [user, loading, updateUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth deve ser usado dentro de AuthProvider");
  }
  return context;
}
