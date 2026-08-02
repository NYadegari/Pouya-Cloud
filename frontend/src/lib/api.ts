const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

async function request(path, options = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  session: () => request("/api/auth/session"),
  me: () => request("/api/me"),
  updatePreferences: (preferences) =>
    request("/api/me", {
      method: "PATCH",
      body: JSON.stringify({ preferences }),
    }),
  requestIdentityChange: (body) =>
    request("/api/me/identity/request", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  confirmIdentityChange: (body) =>
    request("/api/me/identity/confirm", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  listSessions: () => request("/api/me/sessions"),
  revokeSession: (id) =>
    request(`/api/me/sessions/${id}`, { method: "DELETE" }),
  revokeAllSessions: () =>
    request("/api/me/sessions/revoke-all", { method: "POST" }),
  exportData: () => request("/api/me/export"),
  deleteAccount: () => request("/api/me", { method: "DELETE" }),

  requestOtp: (body) =>
    request("/api/auth/otp/request", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  verifyOtp: (body) =>
    request("/api/auth/otp/verify", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  register: (body) =>
    request("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  login: (body) =>
    request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  logout: () => request("/api/auth/logout", { method: "POST" }),
  track: (type, payload = {}) =>
    request("/api/events", {
      method: "POST",
      body: JSON.stringify({ type, payload }),
    }),

  browse: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/api/catalog/browse${q ? `?${q}` : ""}`);
  },
  search: (query) =>
    request(`/api/catalog/search?q=${encodeURIComponent(query || "")}`),
  product: (idOrSlug) => request(`/api/catalog/products/${idOrSlug}`),
  feed: () => request("/api/feed"),

  createOrder: (body) =>
    request("/api/orders", { method: "POST", body: JSON.stringify(body) }),
  listOrders: () => request("/api/orders"),
  createCustomOrder: (body) =>
    request("/api/custom-orders", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  listCustomOrders: () => request("/api/custom-orders"),
  createAlertDraft: (body) =>
    request("/api/alerts", { method: "POST", body: JSON.stringify(body) }),
  listAlerts: () => request("/api/alerts"),
  activateAlert: (id, body) =>
    request(`/api/alerts/${id}/activate`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
};
