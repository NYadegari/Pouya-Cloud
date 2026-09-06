/**
 * Browser: always same-origin `/api/...` so auth cookies stick
 * (Next.js rewrite → backend). Never call :4000 from the browser in local/dev —
 * localhost vs 127.0.0.1 is cross-site and SameSite=Lax cookies are dropped.
 * Server-side / scripts may still use NEXT_PUBLIC_API_URL or localhost:4000.
 */
function apiBase() {
  if (typeof window !== "undefined") return "";
  return (
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.API_PROXY_TARGET ||
    "http://127.0.0.1:4000"
  );
}

async function request(path, options = {}) {
  const timeoutMs = options.timeoutMs ?? 45000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const { timeoutMs: _t, ...fetchOpts } = options;
    const res = await fetch(`${apiBase()}${path}`, {
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(fetchOpts.headers || {}),
      },
      ...fetchOpts,
      signal: controller.signal,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  } catch (err) {
    if (err?.name === "AbortError") {
      throw new Error("پاسخ سرور طول کشید. دوباره تلاش کنید.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  session: () => request("/api/auth/session"),
  me: () => request("/api/me"),
  updatePreferences: (preferences) =>
    request("/api/me", {
      method: "PATCH",
      body: JSON.stringify({ preferences }),
    }),
  updateProfile: (body) =>
    request("/api/me", {
      method: "PATCH",
      body: JSON.stringify(body),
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

  categories: () => request("/api/catalog/categories"),
  browse: (params = {}) => {
    const entries = Object.entries(params).filter(
      ([, v]) => v !== undefined && v !== null && v !== ""
    );
    const q = new URLSearchParams(
      Object.fromEntries(entries.map(([k, v]) => [k, String(v)]))
    ).toString();
    return request(`/api/catalog/browse${q ? `?${q}` : ""}`);
  },
  search: (query, params = {}) => {
    const sp = new URLSearchParams();
    if (query) sp.set("q", query);
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") sp.set(k, String(v));
    });
    const q = sp.toString();
    return request(`/api/catalog/search${q ? `?${q}` : ""}`);
  },
  /** Natural-language RAG + vector search */
  smartSearch: (query, params = {}) => {
    const sp = new URLSearchParams();
    if (query) sp.set("q", query);
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") sp.set(k, String(v));
    });
    const q = sp.toString();
    return request(`/api/catalog/smart-search${q ? `?${q}` : ""}`, {
      timeoutMs: 40000,
    });
  },
  product: (idOrSlug) => request(`/api/catalog/products/${idOrSlug}`),
  productReviews: (idOrSlug) =>
    request(`/api/catalog/products/${idOrSlug}/reviews`),
  postProductReview: (idOrSlug, body) =>
    request(`/api/catalog/products/${idOrSlug}/reviews`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  productQuestions: (idOrSlug) =>
    request(`/api/catalog/products/${idOrSlug}/questions`),
  postProductQuestion: (idOrSlug, body) =>
    request(`/api/catalog/products/${idOrSlug}/questions`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  feed: () => request("/api/feed"),
  home: (params = {}) => {
    const entries = Object.entries(params).filter(
      ([, v]) => v !== undefined && v !== null && v !== ""
    );
    const q = new URLSearchParams(
      Object.fromEntries(entries.map(([k, v]) => [k, String(v)]))
    ).toString();
    return request(`/api/home${q ? `?${q}` : ""}`);
  },
  /** Rich personalization — sends full search/view/cart history */
  homeFeed: (body = {}) =>
    request("/api/home", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  createOrder: (body) =>
    request("/api/orders", { method: "POST", body: JSON.stringify(body) }),
  listOrders: () => request("/api/orders"),
  getOrder: (id) => request(`/api/orders/${id}`),
  payOrder: (id) =>
    request(`/api/orders/${id}/pay`, { method: "POST" }),
  cancelOrder: (id) =>
    request(`/api/orders/${id}/cancel`, { method: "POST" }),
  createCustomOrder: (body) =>
    request("/api/custom-orders", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  listCustomOrders: () => request("/api/custom-orders"),
  getCustomOrder: (id) => request(`/api/custom-orders/${id}`),
  payCustomOrder: (id) =>
    request(`/api/custom-orders/${id}/pay`, { method: "POST" }),
  cancelCustomOrder: (id) =>
    request(`/api/custom-orders/${id}/cancel`, { method: "POST" }),
  adminCustomOrders: () => request("/api/admin/custom-orders"),
  adminUpdateCustomOrder: (id, body) =>
    request(`/api/admin/custom-orders/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  createAlertDraft: (body) =>
    request("/api/alerts", { method: "POST", body: JSON.stringify(body) }),
  listAlerts: () => request("/api/alerts"),
  activateAlert: (id, body) =>
    request(`/api/alerts/${id}/activate`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  // Admin panel
  adminLogin: (body) =>
    request("/api/admin/login", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  adminLoginRoles: () => request("/api/admin/login-roles"),
  adminSubmitSellerApplication: (body) =>
    request("/api/admin/seller-applications", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  adminSellerApplications: (params = {}) => {
    const entries = Object.entries(params).filter(
      ([, v]) => v !== undefined && v !== null && v !== ""
    );
    const q = new URLSearchParams(
      Object.fromEntries(entries.map(([k, v]) => [k, String(v)]))
    ).toString();
    return request(`/api/admin/seller-applications${q ? `?${q}` : ""}`);
  },
  adminApproveSellerApplication: (id, body = {}) =>
    request(`/api/admin/seller-applications/${id}/approve`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  adminRejectSellerApplication: (id, body = {}) =>
    request(`/api/admin/seller-applications/${id}/reject`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  adminRegisterOptions: () => request("/api/admin/register-options"),
  adminRegister: (body) =>
    request("/api/admin/register", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  adminStaff: () => request("/api/admin/staff"),
  adminStaffRoster: () => request("/api/admin/staff-roster"),
  adminCreateStaff: (body) =>
    request("/api/admin/staff", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  adminUpdateStaff: (id, body) =>
    request(`/api/admin/staff/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  adminLogout: () => request("/api/admin/logout", { method: "POST" }),
  adminMe: () => request("/api/admin/me"),
  adminMeta: () => request("/api/admin/meta"),
  adminShops: () => request("/api/admin/shops"),
  adminProducts: (params = {}) => {
    const entries = Object.entries(params).filter(
      ([, v]) => v !== undefined && v !== null && v !== ""
    );
    const q = new URLSearchParams(
      Object.fromEntries(entries.map(([k, v]) => [k, String(v)]))
    ).toString();
    return request(`/api/admin/products${q ? `?${q}` : ""}`);
  },
  adminCreateProduct: (body) =>
    request("/api/admin/products", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  adminUpdateProduct: (id, body) =>
    request(`/api/admin/products/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  adminDeleteProduct: (id) =>
    request(`/api/admin/products/${id}`, { method: "DELETE" }),
  adminReindex: () =>
    request("/api/admin/products/reindex", { method: "POST" }),
  adminOrders: () => request("/api/admin/orders"),
  adminUpdateOrder: (id, body) =>
    request(`/api/admin/orders/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  adminQuestions: (params = {}) => {
    const sp = new URLSearchParams();
    if (params.unanswered) sp.set("unanswered", "1");
    if (params.productId) sp.set("productId", params.productId);
    const q = sp.toString();
    return request(`/api/admin/questions${q ? `?${q}` : ""}`);
  },
  adminReviews: (params = {}) => {
    const sp = new URLSearchParams();
    if (params.productId) sp.set("productId", params.productId);
    const q = sp.toString();
    return request(`/api/admin/reviews${q ? `?${q}` : ""}`);
  },
  adminProductSocial: (productId) =>
    request(`/api/admin/products/${productId}/social`),
  adminAnswerQuestion: (id, body) =>
    request(`/api/admin/questions/${id}/answers`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
};
