"use client";

import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { api } from "@/lib/api";
import { cart } from "@/lib/cart";
import { recentAffinity } from "@/lib/recentSearches";
import {
  getCachedAuthenticated,
  getCachedUserLabel,
  labelFromUser,
  setCachedAuthenticated,
} from "@/lib/authCache";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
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
  affinity?: {
    categories?: { key: string; label: string; score: number }[];
    brands?: { key: string; score: number }[];
  };
  sections?: HomeSection[];
};

export default function ForYouPage() {
  const pathname = usePathname();
  const [feed, setFeed] = useState<HomeFeed | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [greeting, setGreeting] = useState<string | null>(null);
  const [authed, setAuthed] = useState(false);
  const [titleReady, setTitleReady] = useState(false);

  useLayoutEffect(() => {
    const auth = getCachedAuthenticated();
    if (auth === true) {
      setAuthed(true);
      setGreeting(getCachedUserLabel() || "");
      setTitleReady(true);
    } else if (auth === false) {
      setAuthed(false);
      setGreeting(null);
      setTitleReady(true);
    }
  }, []);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const me = await api.me().catch(() => null);
      if (me?.authenticated) {
        setAuthed(true);
        const label = labelFromUser(me.user);
        setGreeting(label || "");
        setCachedAuthenticated(true, label);
      } else {
        setAuthed(false);
        setGreeting(null);
        setCachedAuthenticated(false);
      }
      setTitleReady(true);
      const cartIds = cart.getAll().map((i) => i.productId);
      const signals = recentAffinity.exportSignals();
      const data = await api.homeFeed({
        signals,
        cartIds,
        limit: 12,
      });
      setFeed(data.feed || null);
      await api.track("home_viewed", { path: "/for-you" }).catch(() => {});
    } catch (e) {
      setError(e instanceof Error ? e.message : "بارگذاری پیشنهادها ناموفق بود");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (pathname === "/for-you") loadFeed();
  }, [pathname, loadFeed]);

  useEffect(() => {
    const onAffinity = () => {
      if (pathname === "/for-you") loadFeed();
    };
    window.addEventListener("pc-affinity-changed", onAffinity);
    return () => window.removeEventListener("pc-affinity-changed", onAffinity);
  }, [pathname, loadFeed]);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible" && pathname === "/for-you") {
        loadFeed();
      }
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [pathname, loadFeed]);

  return (
    <AppShell active="foryou" wide>
      <PageHeader
        eyebrow="پیشنهادهای شما"
        title={
          !titleReady
            ? "\u00A0"
            : greeting === null
              ? "بر اساس بازدیدهای این دستگاه"
              : greeting
                ? `سلام ${greeting}`
                : "سلام"
        }
        description={
          authed
            ? "از روی حساب و سابقهٔ جست‌وجو و سبد خرید پیشنهاد می‌شود."
            : "بدون ورود هم کار می‌کند: سلیقه روی همین مرورگر با کوکی ذخیره می‌شود."
        }
        actions={
          <>
            <a href="/shop" className="rounded-xl bg-accent px-5 py-3 text-sm font-semibold text-white transition hover:bg-accent-dim">
              ادامه در فروشگاه
            </a>
            {authed ? (
              <a href="/orders" className="btn-ghost">پیگیری سفارش‌ها</a>
            ) : (
              <a href="/auth?next=/for-you" className="btn-ghost">ورود اختیاری</a>
            )}
          </>
        }
      />

      <div className="space-y-10">
        {feed?.affinity &&
        (feed.affinity.categories?.length || feed.affinity.brands?.length) ? (
          <div className="flex flex-wrap gap-2">
            {feed.affinity.categories?.map((c) => (
              <a
                key={c.key}
                href={`/shop?category=${encodeURIComponent(c.key)}`}
                className="rounded-full border border-line/70 bg-panel/40 px-3 py-1 text-[11px] text-mute hover:border-accent/40 hover:text-accent"
              >
                {c.label}
              </a>
            ))}
            {feed.affinity.brands?.map((b) => (
              <a
                key={b.key}
                href={`/shop?q=${encodeURIComponent(b.key)}`}
                className="rounded-full border border-warm/30 bg-warm/5 px-3 py-1 text-[11px] text-warm hover:bg-warm/10"
              >
                {b.key}
              </a>
            ))}
          </div>
        ) : null}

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
            <p className="mb-2 text-xs text-mute">جست‌وجوهای اخیر این دستگاه</p>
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

        {error && <p className="alert-error">{error}</p>}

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
      </div>
    </AppShell>
  );
}
