/** In-memory + sessionStorage cache to avoid auth UI flash on navigation. */

const AUTH_KEY = "pc_auth_cached";
const LABEL_KEY = "pc_user_label";

let memoryAuth: boolean | null = null;
let memoryLabel: string | null | undefined = undefined;

export function getCachedAuthenticated(): boolean | null {
  if (memoryAuth != null) return memoryAuth;
  if (typeof window === "undefined") return null;
  try {
    const v = sessionStorage.getItem(AUTH_KEY);
    if (v === "1") {
      memoryAuth = true;
      return true;
    }
    if (v === "0") {
      memoryAuth = false;
      return false;
    }
  } catch {
    /* private mode */
  }
  return null;
}

export function getCachedUserLabel(): string | null {
  if (memoryLabel !== undefined) return memoryLabel;
  if (typeof window === "undefined") return null;
  try {
    const v = sessionStorage.getItem(LABEL_KEY);
    memoryLabel = v && v.trim() ? v.trim() : null;
    return memoryLabel;
  } catch {
    memoryLabel = null;
    return null;
  }
}

export function setCachedUserLabel(label: string | null) {
  const next = label?.trim() || null;
  memoryLabel = next;
  if (typeof window === "undefined") return;
  try {
    if (next) sessionStorage.setItem(LABEL_KEY, next);
    else sessionStorage.removeItem(LABEL_KEY);
  } catch {
    /* ignore */
  }
}

export function setCachedAuthenticated(
  value: boolean,
  label?: string | null
) {
  memoryAuth = value;
  if (typeof window === "undefined") {
    if (!value) memoryLabel = null;
    else if (label !== undefined) memoryLabel = label?.trim() || null;
    return;
  }
  try {
    sessionStorage.setItem(AUTH_KEY, value ? "1" : "0");
  } catch {
    /* ignore */
  }
  if (!value) {
    setCachedUserLabel(null);
  } else if (label !== undefined) {
    setCachedUserLabel(label);
  }
}

/** Prefer firstName, then phone, then email local-part. */
export function labelFromUser(user: {
  firstName?: string | null;
  phone?: string | null;
  email?: string | null;
} | null | undefined): string | null {
  if (!user) return null;
  return user.firstName || user.phone || user.email || null;
}

export function clearCachedAuthenticated() {
  memoryAuth = null;
  memoryLabel = undefined;
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(AUTH_KEY);
    sessionStorage.removeItem(LABEL_KEY);
  } catch {
    /* ignore */
  }
}
