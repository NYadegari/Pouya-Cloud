"use client";

import { FormEvent, useCallback, useEffect, useLayoutEffect, useState } from "react";
import { api } from "@/lib/api";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { ProductCard } from "@/components/ProductCard";
import { GuestFeedStrip } from "@/components/GuestFeedStrip";
import { recentSearches, recentAffinity } from "@/lib/recentSearches";
import {
  getCachedAuthenticated,
  getCachedUserLabel,
  labelFromUser,
  setCachedAuthenticated,
} from "@/lib/authCache";
import type {
  Category,
  Product,
  SearchInterpretation,
} from "@/lib/format";

const EXAMPLE_QUERIES = [
  "مک‌بوک ایر دانشجویی زیر ۸۰ میلیون",
  "آیفون سامسونگ یا شیائومی زیر ۳۰ تومن",
  "ایرپادز پرو نویزکنسلینگ",
  "گلکسی S25 اولترا",
];

export default function ShopPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [category, setCategory] = useState<string>("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [greeting, setGreeting] = useState<string | null>(null);
  const [titleReady, setTitleReady] = useState(false);

  useLayoutEffect(() => {
    const auth = getCachedAuthenticated();
    if (auth === true) {
      setGreeting(getCachedUserLabel() || "");
      setTitleReady(true);
    } else if (auth === false) {
      setGreeting(null);
      setTitleReady(true);
    }
    // auth === null → wait for /me so we never flash guest title for a logged-in user
  }, []);
  const [total, setTotal] = useState(0);
  const [answer, setAnswer] = useState<string | null>(null);
  const [interpretation, setInterpretation] =
    useState<SearchInterpretation | null>(null);
  const [method, setMethod] = useState<string | null>(null);

  const loadProducts = useCallback(
    async (opts?: { q?: string; category?: string }) => {
      const q = (opts?.q ?? query).trim();
      const cat = opts?.category !== undefined ? opts.category : category;
      setLoading(true);
      setError(null);
      try {
        if (q) {
          const data = await api.smartSearch(q, {
            category: cat || undefined,
            limit: 36,
          });
          setProducts(data.products || []);
          setTotal(data.total ?? data.products?.length ?? 0);
          setAnswer(data.answer || null);
          setInterpretation(data.interpretation || null);
          setMethod(data.method || "rag+vector");
          const hits = (data.products || []).slice(0, 12);
          const category =
            data.interpretation?.category || cat || null;
          const brands = [
            ...new Set(
              hits.map((p: Product) => p.brand).filter(Boolean) as string[]
            ),
          ].slice(0, 6);
          recentSearches.remember({
            q,
            productIds: hits.map((p: Product) => p.id).filter(Boolean),
            category,
            brands,
          });
          api
            .track("smart_search", {
              q,
              category,
              brands,
              productIds: hits.map((p: Product) => p.id).filter(Boolean),
            })
            .catch(() => {});
        } else {
          const data = await api.browse({
            category: cat || undefined,
            limit: 200,
          });
          setProducts(data.products || []);
          setTotal(data.total ?? data.products?.length ?? 0);
          setAnswer(null);
          setInterpretation(null);
          setMethod(null);
          if (cat) {
            recentAffinity.rememberCategory(cat);
            api.track("category_browse", { category: cat }).catch(() => {});
          }
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "بارگذاری فروشگاه ناموفق بود");
      } finally {
        setLoading(false);
      }
    },
    [query, category]
  );

  useEffect(() => {
    (async () => {
      const params =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search)
          : null;
      const initialQ = params?.get("q")?.trim() || "";
      const initialCat = params?.get("category")?.trim() || "";
      if (initialQ) setQuery(initialQ);
      if (initialCat) {
        setCategory(initialCat);
        recentAffinity.rememberCategory(initialCat);
      }

      try {
        const [me, cats] = await Promise.all([
          api.me().catch(() => null),
          api.categories().catch(() => ({ categories: [] })),
        ]);
        api.track("shop_viewed", { path: "/shop" }).catch(() => {});
        if (me?.authenticated) {
          const label = labelFromUser(me.user);
          setGreeting(label || "");
          setCachedAuthenticated(true, label);
        } else {
          setGreeting(null);
          setCachedAuthenticated(false);
        }
        setTitleReady(true);
        setCategories(cats.categories || []);
      } catch {
        setTitleReady(true);
      }
      await loadProducts({
        q: initialQ,
        category: initialCat,
      });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onSearch(e: FormEvent) {
    e.preventDefault();
    await loadProducts();
  }

  async function runExample(example: string) {
    setQuery(example);
    setCategory("");
    await loadProducts({ q: example, category: "" });
  }

  async function selectCategory(key: string) {
    const next = category === key ? "" : key;
    setCategory(next);
    if (next) {
      recentAffinity.rememberCategory(next);
      api.track("category_browse", { category: next }).catch(() => {});
    }
    await loadProducts({ category: next });
  }

  return (
    <AppShell active="shop" wide>
      <PageHeader
        eyebrow="فروشگاه پویا کلود"
        title={
          !titleReady
            ? "\u00A0"
            : greeting === null
              ? "کشف محصول"
              : greeting
                ? `سلام ${greeting}`
                : "سلام"
        }
        description="بدون ساخت حساب هم می‌توانید بگردید و به سبد اضافه کنید. ورود فقط برای ثبت سفارش و پرداخت لازم است."
      />

      <div className="card mb-6 animate-in-delay space-y-4">
        <form onSubmit={onSearch} className="flex gap-3">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="مثلاً: مک‌بوک ایر دانشجویی زیر ۸۰ میلیون"
            className="input-field flex-1"
          />
          <button
            type="submit"
            className="shrink-0 rounded-xl bg-accent px-5 py-3 text-sm font-semibold text-white transition hover:bg-accent-dim"
          >
            جست‌وجوی هوشمند
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {EXAMPLE_QUERIES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => runExample(ex)}
              className="chip"
            >
              {ex}
            </button>
          ))}
        </div>
      </div>

      {categories.length > 0 && (
        <div className="mb-6 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => selectCategory("")}
            className={`chip ${!category ? "chip-active" : ""}`}
          >
            همه
          </button>
          {categories.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => selectCategory(c.key)}
              className={`chip ${category === c.key ? "chip-active" : ""}`}
            >
              {c.label}
              <span className="mr-1 opacity-70" dir="ltr">
                ({c.count})
              </span>
            </button>
          ))}
        </div>
      )}

      {answer && <div className="alert-info mb-4">{answer}</div>}

      {interpretation?.chips && interpretation.chips.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {interpretation.chips.map((chip) => (
            <span key={`${chip.type}-${chip.value}`} className="chip">
              {chip.label}
            </span>
          ))}
          {method && (
            <span className="chip opacity-70" dir="ltr">
              {method}
            </span>
          )}
        </div>
      )}

      {!loading && !error && (
        <p className="mb-4 text-xs text-mute">
          {total.toLocaleString("fa-IR")} محصول
          {category
            ? ` در «${categories.find((c) => c.key === category)?.label || category}»`
            : ""}
          {query.trim() ? ` برای جست‌وجوی هوشمند` : ""}
        </p>
      )}

      {error && <p className="alert-error mb-4">{error}</p>}

      {!query.trim() && !category && <GuestFeedStrip />}

      {loading ? (
        <p className="text-sm text-mute">در حال بازیابی معنایی…</p>
      ) : products.length === 0 ? (
        <div className="glass px-6 py-10 text-center text-sm text-mute">
          محصولی پیدا نشد.
          <button
            type="button"
            className="mt-4 block w-full text-accent hover:underline"
            onClick={() => {
              setQuery("");
              setCategory("");
              setAnswer(null);
              setInterpretation(null);
              loadProducts({ q: "", category: "" });
            }}
          >
            بازگشت به همه محصولات
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {products.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </AppShell>
  );
}
