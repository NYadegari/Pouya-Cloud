"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { cart } from "@/lib/cart";
import { recentSearches } from "@/lib/recentSearches";
import { ShopHeader } from "@/components/ShopHeader";
import { ProductCard } from "@/components/ProductCard";
import type { Product } from "@/lib/format";

type HomeSection = {
  key: string;
  title: string;
  subtitle?: string;
  products: Product[];
};

type HomeFeed = {
  personalized?: boolean;
  reasons?: string[];
  recentQueries?: string[];
  sections?: HomeSection[];
};

export default function HomePage() {
  const [feed, setFeed] = useState<HomeFeed | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [greeting, setGreeting] = useState<string | null>(null);
  const [authed, setAuthed] = useState(false);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const me = await api.me().catch(() => null);
        if (me?.authenticated) {
          setAuthed(true);
          setGreeting(
            me.user?.firstName || me.user?.phone || me.user?.email || null
          );
        }
        const cartIds = cart.getAll().map((i) => i.productId).join(",");
        const queries = recentSearches.queries(5).join("|");
        const searchIds = recentSearches.productIds(24).join(",");
        const data = await api.home({
          cartIds: cartIds || undefined,
          queries: queries || undefined,
          searchIds: searchIds || undefined,
          limit: 12,
        });
        setFeed(data.feed || null);
        await api.track("home_viewed", { path: "/" }).catch(() => {});
      } catch (e) {
        setError(e instanceof Error ? e.message : "بارگذاری خانه ناموفق بود");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div className="min-h-screen">
      <ShopHeader active="home" />
      <main className="mx-auto max-w-5xl space-y-10 px-5 py-8 sm:py-10">
        <section className="animate-in max-w-2xl">
          <p className="mb-2 text-sm font-medium text-accent">خانه پویا کلود</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            {greeting ? `سلام ${greeting}` : "پیشنهادهای شما"}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-mute sm:text-base">
            بر اساس جست‌وجوها، سبد خرید و سفارش‌های قبلی، کالاهای مرتبط نشان
            داده می‌شوند.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <a
              href="/shop"
              className="rounded-2xl bg-accent px-5 py-3 text-sm font-semibold text-ink transition hover:bg-accent-dim"
            >
              رفتن به فروشگاه و جست‌وجوی هوشمند
            </a>
            {authed ? (
              <a href="/orders" className="btn-ghost">
                پیگیری سفارش‌ها
              </a>
            ) : (
              <a href="/auth" className="btn-ghost">
                ورود برای پیشنهاد دقیق‌تر
              </a>
            )}
          </div>
        </section>

        {feed?.reasons && feed.reasons.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {feed.reasons.map((r) => (
              <span
                key={r}
                className="rounded-full border border-line/70 bg-panel/50 px-3 py-1 text-[11px] text-mute"
              >
                {r}
              </span>
            ))}
          </div>
        )}

        {feed?.recentQueries && feed.recentQueries.length > 0 && (
          <div>
            <p className="mb-2 text-xs text-mute">جست‌وجوهای اخیر</p>
            <div className="flex flex-wrap gap-2">
              {feed.recentQueries.map((q) => (
                <a
                  key={q}
                  href={`/shop?q=${encodeURIComponent(q)}`}
                  className="rounded-full border border-accent/30 bg-accent/5 px-3 py-1 text-xs text-accent hover:bg-accent/10"
                >
                  {q}
                </a>
              ))}
            </div>
          </div>
        )}

        {error && (
          <p className="rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </p>
        )}

        {loading ? (
          <p className="text-sm text-mute">در حال آماده‌سازی پیشنهادها…</p>
        ) : (
          (feed?.sections || []).map((section) => (
            <section key={section.key} className="space-y-4">
              <div>
                <h2 className="font-display text-xl font-semibold">
                  {section.title}
                </h2>
                {section.subtitle && (
                  <p className="mt-1 text-sm text-mute">{section.subtitle}</p>
                )}
              </div>
              {section.products?.length ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {section.products.map((p) => (
                    <ProductCard key={`${section.key}-${p.id}`} product={p} />
                  ))}
                </div>
              ) : (
                <p className="text-sm text-mute">موردی برای نمایش نیست.</p>
              )}
            </section>
          ))
        )}
      </main>
    </div>
  );
}
