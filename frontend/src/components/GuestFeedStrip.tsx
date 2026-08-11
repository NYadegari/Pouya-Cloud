"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { cart } from "@/lib/cart";
import { recentAffinity } from "@/lib/recentSearches";
import { ProductCard } from "@/components/ProductCard";
import type { Product } from "@/lib/format";

type Section = {
  key: string;
  title: string;
  subtitle?: string;
  products: Product[];
};

/** Personalized strip for guests (cookie + local affinity) and logged-in users. */
export function GuestFeedStrip() {
  const [section, setSection] = useState<Section | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await api.homeFeed({
          signals: recentAffinity.exportSignals(),
          cartIds: cart.getAll().map((i) => i.productId),
          limit: 8,
        });
        const first = (data.feed?.sections || []).find(
          (s: Section) => s.products?.length
        );
        if (!cancelled) setSection(first || null);
      } catch {
        if (!cancelled) setSection(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!section?.products?.length) return null;

  return (
    <section className="mb-10 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold">{section.title}</h2>
          <p className="mt-1 text-xs text-mute">
            بر اساس بازدید و جست‌وجوی همین مرورگر — ورود لازم نیست
          </p>
        </div>
        <a href="/for-you" className="text-xs text-accent hover:underline">
          همه پیشنهادها
        </a>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {section.products.slice(0, 6).map((p) => (
          <ProductCard key={`strip-${p.id}`} product={p} />
        ))}
      </div>
    </section>
  );
}
