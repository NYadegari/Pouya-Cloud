"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { ShopHeader } from "@/components/ShopHeader";
import { ProductCard } from "@/components/ProductCard";
import { GuestFeedStrip } from "@/components/GuestFeedStrip";
import { recentSearches, recentAffinity } from "@/lib/recentSearches";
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
        await api.track("shop_viewed", { path: "/shop" });
        const [me, cats] = await Promise.all([
          api.me().catch(() => null),
          api.categories().catch(() => ({ categories: [] })),
        ]);
        if (me?.authenticated) {
          const label =
            me.user?.firstName || me.user?.phone || me.user?.email || null;
          setGreeting(label);
        }
        setCategories(cats.categories || []);
      } catch {
        /* guest ok */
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
    <div className="min-h-screen">
      <ShopHeader active="shop" />

      <main className="mx-auto max-w-5xl px-5 py-8 sm:py-10">
        <section className="animate-in mb-8 max-w-2xl">
          <p className="mb-2 text-sm font-medium text-accent">فروشگاه پویا کلود</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            {greeting ? `سلام ${greeting}` : "کشف محصول"}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-mute sm:text-base">
            بدون ساخت حساب هم می‌توانید بگردید و به سبد اضافه کنید. ورود فقط برای
            ثبت سفارش و پرداخت لازم است. جست‌وجوی هوشمند با وکتور و RAG کار می‌کند.
          </p>
        </section>

        <form onSubmit={onSearch} className="animate-in-delay mb-3 flex gap-3">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="مثلاً: مک‌بوک ایر دانشجویی زیر ۸۰ میلیون"
            className="input-field flex-1"
          />
          <button
            type="submit"
            className="shrink-0 rounded-2xl bg-accent px-5 py-3.5 text-sm font-semibold text-ink transition hover:bg-accent-dim"
          >
            جست‌وجوی هوشمند
          </button>
        </form>

        <div className="mb-6 flex flex-wrap gap-2">
          {EXAMPLE_QUERIES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => runExample(ex)}
              className="rounded-full border border-line/70 bg-panel/40 px-3 py-1 text-[11px] text-mute transition hover:border-accent/40 hover:text-white"
            >
              {ex}
            </button>
          ))}
        </div>

        {categories.length > 0 && (
          <div className="mb-6 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => selectCategory("")}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                !category
                  ? "bg-accent text-ink"
                  : "border border-line/80 bg-panel/50 text-mute hover:border-accent/40 hover:text-white"
              }`}
            >
              همه
            </button>
            {categories.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => selectCategory(c.key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                  category === c.key
                    ? "bg-accent text-ink"
                    : "border border-line/80 bg-panel/50 text-mute hover:border-accent/40 hover:text-white"
                }`}
              >
                {c.label}
                <span className="mr-1 opacity-70" dir="ltr">
                  ({c.count})
                </span>
              </button>
            ))}
          </div>
        )}

        {answer && (
          <div className="mb-4 rounded-[22px] border border-accent/25 bg-accent/5 px-4 py-3 text-sm leading-7 text-accent">
            {answer}
          </div>
        )}

        {interpretation?.chips && interpretation.chips.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-2">
            {interpretation.chips.map((chip) => (
              <span
                key={`${chip.type}-${chip.value}`}
                className="rounded-full border border-line/80 bg-panel/60 px-3 py-1 text-[11px] text-mute"
              >
                {chip.label}
              </span>
            ))}
            {method && (
              <span className="rounded-full border border-line/50 px-3 py-1 text-[11px] text-mute/70" dir="ltr">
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

        {error && (
          <p className="mb-4 rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </p>
        )}

        {!query.trim() && !category && <GuestFeedStrip />}

        {loading ? (
          <p className="text-sm text-mute">در حال بازیابی معنایی…</p>
        ) : products.length === 0 ? (
          <div className="glass rounded-[24px] px-6 py-10 text-center text-sm text-mute">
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
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
