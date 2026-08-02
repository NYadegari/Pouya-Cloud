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
  logout: () => request("/api/auth/logout", { method: "POST" }),
  track: (type, payload = {}) =>
    request("/api/events", {
      method: "POST",
      body: JSON.stringify({ type, payload }),
    }),
};
