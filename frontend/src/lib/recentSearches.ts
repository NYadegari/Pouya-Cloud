const KEY = "pc_recent_searches";
const MAX = 8;

export type RecentSearch = {
  q: string;
  productIds?: string[];
  category?: string | null;
  brands?: string[];
  at: number;
};

function read(): RecentSearch[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function write(items: RecentSearch[]) {
  localStorage.setItem(KEY, JSON.stringify(items.slice(0, MAX)));
}

export const recentSearches = {
  getAll: read,
  /** Newest-first unique queries */
  queries(limit = 5): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const row of read()) {
      const q = String(row.q || "").trim();
      if (!q || seen.has(q)) continue;
      seen.add(q);
      out.push(q);
      if (out.length >= limit) break;
    }
    return out;
  },
  productIds(limit = 24): string[] {
    const ids: string[] = [];
    const seen = new Set<string>();
    for (const row of read()) {
      for (const id of row.productIds || []) {
        if (!id || seen.has(id)) continue;
        seen.add(id);
        ids.push(id);
        if (ids.length >= limit) return ids;
      }
    }
    return ids;
  },
  remember(entry: Omit<RecentSearch, "at">) {
    const q = String(entry.q || "").trim();
    if (!q) return read();
    const next: RecentSearch[] = [
      {
        q,
        productIds: (entry.productIds || []).slice(0, 12),
        category: entry.category || null,
        brands: (entry.brands || []).filter(Boolean).slice(0, 6),
        at: Date.now(),
      },
      ...read().filter((r) => r.q !== q),
    ];
    write(next);
    return next;
  },
};
