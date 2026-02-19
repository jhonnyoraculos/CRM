const API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? "http://localhost:4000";
const TOKEN_KEY = "crm-jr-token";
const LEGACY_TOKEN_KEYS = ["crm-prototipo-token"];

let authToken: string | null =
  typeof window !== "undefined"
    ? localStorage.getItem(TOKEN_KEY) ??
      LEGACY_TOKEN_KEYS.map((key) => localStorage.getItem(key)).find((value) => Boolean(value)) ??
      null
    : null;

export const setAuthToken = (token: string | null) => {
  authToken = token;
  if (typeof window === "undefined") return;
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
    LEGACY_TOKEN_KEYS.forEach((key) => localStorage.removeItem(key));
  } else {
    localStorage.removeItem(TOKEN_KEY);
    LEGACY_TOKEN_KEYS.forEach((key) => localStorage.removeItem(key));
  }
};

export const getAuthToken = () => authToken;

type ApiOptions = {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
};

export async function apiRequest<T>(path: string, options: ApiOptions = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: options.method ?? "GET",
      headers: {
        "Content-Type": "application/json",
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new Error(
      `Nao foi possivel conectar na API (${API_URL}). Verifique se a API esta online e se o VITE_API_URL esta correto.`,
    );
  }

  if (!response.ok) {
    let message = `Erro ${response.status}`;
    try {
      const payload = (await response.json()) as { message?: string };
      if (payload.message) message = payload.message;
    } catch {
      // ignore json parse error and keep status-based message
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
