"use client";

import { Suspense, useCallback, useEffect, useLayoutEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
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
  return (
    <Suspense fallback={<div className="min-h-screen bg-ink" />}>
      <ShopPageInner />
    </Suspense>
  );
}

function ShopPageInner() {
  const searchParams = useSearchParams();
  const urlQuery = (searchParams.get("q") || "").trim();
  const urlCategory = (searchParams.get("category") || "").trim();

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [category, setCategory] = useState<string>("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [greeting, setGreeting] = useState<string | null>(null);
  const [titleReady, setTitleReady] = useState(false);
  const [total, setTotal] = useState(0);
  const [answer, setAnswer] = useState<string | null>(null);
  const [interpretation, setInterpretation] =
    useState<SearchInterpretation | null>(null);
  const [method, setMethod] = useState<string | null>(null);

  useLayoutEffect(() => {
    const auth = getCachedAuthenticated();
    if (auth === true) {
      setGreeting(getCachedUserLabel() || "");
      setTitleReady(true);
    } else if (auth === false) {
      setGreeting(null);
      setTitleReady(true);
    }
  }, []);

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
          const hitCategory = data.interpretation?.category || cat || null;
          const brands = [
            ...new Set(
              hits.map((p: Product) => p.brand).filter(Boolean) as string[]
            ),
          ].slice(0, 6);
          recentSearches.remember({
            q,
            productIds: hits.map((p: Product) => p.id).filter(Boolean),
            category: hitCategory,
            brands,
          });
          api
            .track("smart_search", {
              q,
              category: hitCategory,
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
    })();
  }, []);

  useEffect(() => {
    setQuery(urlQuery);
    setCategory(urlCategory);
    if (urlCategory) recentAffinity.rememberCategory(urlCategory);
    loadProducts({ q: urlQuery, category: urlCategory });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlQuery, urlCategory]);

  function runExample(example: string) {
    window.location.href = `/shop?q=${encodeURIComponent(example)}`;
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

      <div className="mb-6 flex flex-wrap gap-2 animate-in-delay">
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
          {category ? (
            <>
              {" · "}
              <a href="/shop" className="text-accent hover:underline">
                حذف فیلتر دسته
              </a>
            </>
          ) : null}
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
              window.location.href = "/shop";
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
