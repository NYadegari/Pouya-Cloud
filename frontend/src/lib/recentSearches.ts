const SEARCH_KEY = "pc_recent_searches";
const VIEW_KEY = "pc_recent_views";
const CART_KEY = "pc_recent_cart_affinity";
const CATEGORY_KEY = "pc_recent_categories";
const MAX_SEARCHES = 20;
const MAX_VIEWS = 50;
const MAX_CART = 30;
const MAX_CATEGORIES = 15;

export type RecentSearch = {
  q: string;
  productIds?: string[];
  category?: string | null;
  brands?: string[];
  at: number;
};

export type AffinityItem = {
  productId: string;
  slug?: string;
  title?: string;
  category?: string | null;
  brand?: string | null;
  at: number;
};

export type CategoryAffinity = {
  category: string;
  at: number;
};

export type HomeSignals = {
  searches: RecentSearch[];
  views: AffinityItem[];
  cartAdds: AffinityItem[];
  categories: CategoryAffinity[];
};

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
  window.dispatchEvent(new Event("pc-affinity-changed"));
}

function readSearches(): RecentSearch[] {
  const v = readJson<unknown>(SEARCH_KEY, []);
  return Array.isArray(v) ? (v as RecentSearch[]) : [];
}

function readViews(): AffinityItem[] {
  const v = readJson<unknown>(VIEW_KEY, []);
  return Array.isArray(v) ? (v as AffinityItem[]) : [];
}

function readCartAffinity(): AffinityItem[] {
  const v = readJson<unknown>(CART_KEY, []);
  return Array.isArray(v) ? (v as AffinityItem[]) : [];
}

function readCategories(): CategoryAffinity[] {
  const v = readJson<unknown>(CATEGORY_KEY, []);
  return Array.isArray(v) ? (v as CategoryAffinity[]) : [];
}

export const recentSearches = {
  getAll: readSearches,

  queries(limit = 15): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const row of readSearches()) {
      const q = String(row.q || "").trim();
      if (!q || seen.has(q)) continue;
      seen.add(q);
      out.push(q);
      if (out.length >= limit) break;
    }
    return out;
  },

  productIds(limit = 48, perSearch = 5): string[] {
    const ids: string[] = [];
    const seen = new Set<string>();
    for (const row of readSearches()) {
      let taken = 0;
      for (const id of row.productIds || []) {
        if (!id || seen.has(id)) continue;
        seen.add(id);
        ids.push(id);
        taken += 1;
        if (ids.length >= limit) return ids;
        if (taken >= perSearch) break;
      }
    }
    return ids;
  },

  remember(entry: Omit<RecentSearch, "at">) {
    const q = String(entry.q || "").trim();
    if (!q) return readSearches();
    const next: RecentSearch[] = [
      {
        q,
        productIds: (entry.productIds || []).slice(0, 12),
        category: entry.category || null,
        brands: (entry.brands || []).filter(Boolean).slice(0, 6),
        at: Date.now(),
      },
      ...readSearches().filter((r) => r.q !== q),
    ];
    writeJson(SEARCH_KEY, next.slice(0, MAX_SEARCHES));
    return next;
  },
};

export const recentAffinity = {
  rememberView(item: Omit<AffinityItem, "at">) {
    if (!item.productId) return;
    const next = [
      { ...item, at: Date.now() },
      ...readViews().filter((v) => v.productId !== item.productId),
    ].slice(0, MAX_VIEWS);
    writeJson(VIEW_KEY, next);
  },

  rememberCart(item: Omit<AffinityItem, "at">) {
    if (!item.productId) return;
    const next = [
      { ...item, at: Date.now() },
      ...readCartAffinity().filter((v) => v.productId !== item.productId),
    ].slice(0, MAX_CART);
    writeJson(CART_KEY, next);
  },

  rememberCategory(category: string) {
    const cat = String(category || "").trim();
    if (!cat) return;
    const next = [
      { category: cat, at: Date.now() },
      ...readCategories().filter((c) => c.category !== cat),
    ].slice(0, MAX_CATEGORIES);
    writeJson(CATEGORY_KEY, next);
  },

  viewIds(limit = 40): string[] {
    return readViews()
      .map((v) => v.productId)
      .filter(Boolean)
      .slice(0, limit);
  },

  historyIds(limit = 40): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    const views = readViews();
    const carts = readCartAffinity();
    const maxLen = Math.max(views.length, carts.length);
    for (let i = 0; i < maxLen; i++) {
      for (const row of [carts[i], views[i]]) {
        if (!row?.productId || seen.has(row.productId)) continue;
        seen.add(row.productId);
        out.push(row.productId);
        if (out.length >= limit) return out;
      }
    }
    return out;
  },

  /** Full structured payload for home personalization API */
  exportSignals(): HomeSignals {
    return {
      searches: readSearches(),
      views: readViews(),
      cartAdds: readCartAffinity(),
      categories: readCategories(),
    };
  },
};
