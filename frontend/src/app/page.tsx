"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { ProductCard } from "@/components/ProductCard";
import { GuestFeedStrip } from "@/components/GuestFeedStrip";
import { CategoryIcon } from "@/components/CategoryIcon";
import { HeroSlider } from "@/components/HeroSlider";
import { api } from "@/lib/api";
import type { Category, Product } from "@/lib/format";

const PROMO_TILES = [
  {
    href: "/shop?q=" + encodeURIComponent("مک‌بوک ایر دانشجویی"),
    title: "لپ‌تاپ دانشجویی",
    subtitle: "جست‌وجوی هوشمند برای بودجه و نیاز شما",
    image: "/landing/laptop.jpg",
  },
  {
    href: "/shop?category=phones",
    title: "موبایل‌های روز",
    subtitle: "موجود در انبار و پیشنهادهای بیرونی",
    image: "/landing/phones.jpg",
  },
  {
    href: "/for-you",
    title: "پیشنهاد مخصوص شما",
    subtitle: "بر اساس همین مرورگر — بدون ورود هم کار می‌کند",
    image: "/landing/foryou.jpg",
  },
];

export default function HomePage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [amazing, setAmazing] = useState<Product[]>([]);
  const [inStock, setInStock] = useState<Product[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [cats, browse] = await Promise.all([
          api.categories().catch(() => ({ categories: [] })),
          api.browse({ limit: 48 }).catch(() => ({ products: [] })),
        ]);
        if (cancelled) return;
        setCategories(cats.categories || []);
        const products = (browse.products || []) as Product[];
        setAmazing(
          products.filter((p) => p.featured || p.source === "owned").slice(0, 8)
        );
        setInStock(products.filter((p) => p.inStock).slice(0, 8));
        api.track("home_viewed", { path: "/" }).catch(() => {});
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <AppShell active="home" flush>
      <HeroSlider />

      {categories.length > 0 && (
        <section className="border-b border-line/50 bg-panel">
          <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
            <div className="mb-5 flex items-end justify-between gap-3">
              <h2 className="font-display text-lg font-semibold text-fg">
                دسته‌بندی‌ها
              </h2>
              <Link
                href="/shop"
                className="text-xs text-accent transition hover:underline"
              >
                همه کالاها
              </Link>
            </div>
            <div className="flex gap-4 overflow-x-auto pb-2 sm:grid sm:grid-cols-4 sm:gap-6 sm:overflow-visible lg:grid-cols-8">
              {categories.map((c, i) => (
                <Link
                  key={c.key}
                  href={`/shop?category=${encodeURIComponent(c.key)}`}
                  className="stagger-in group flex w-20 shrink-0 flex-col items-center gap-2 sm:w-auto"
                  style={{ animationDelay: `${i * 55}ms` }}
                >
                  <span className="float-soft flex h-16 w-16 items-center justify-center rounded-full border border-line/80 bg-ink text-accent shadow-sm transition duration-300 group-hover:border-warm/40 group-hover:text-warm group-hover:shadow-glow-warm sm:h-[4.5rem] sm:w-[4.5rem]">
                    <CategoryIcon
                      categoryKey={c.key}
                      className="h-7 w-7 sm:h-8 sm:w-8"
                    />
                  </span>
                  <span className="text-center text-xs text-mute transition group-hover:text-fg">
                    {c.label}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="grid gap-4 md:grid-cols-3">
          {PROMO_TILES.map((tile, i) => (
            <Link
              key={tile.title}
              href={tile.href}
              className="stagger-in group relative min-h-[220px] overflow-hidden rounded-2xl border border-line/70"
              style={{ animationDelay: `${i * 90}ms` }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={tile.image}
                alt=""
                className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-[1.06]"
                loading="lazy"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/45 to-black/10 transition group-hover:from-black/85" />
              <div className="relative flex h-full min-h-[220px] flex-col justify-end p-6 transition duration-300 group-hover:translate-y-[-2px]">
                <p className="font-display text-lg font-semibold text-white">
                  {tile.title}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-white/75">
                  {tile.subtitle}
                </p>
                <span className="mt-4 inline-block text-xs font-medium text-orange-300 transition group-hover:translate-x-[-4px]">
                  مشاهده ‹
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-4 sm:px-6">
        <Link
          href="/shop"
          className="group relative block overflow-hidden rounded-2xl border border-line/70"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/landing/banner.jpg"
            alt=""
            className="h-44 w-full object-cover transition duration-700 group-hover:scale-[1.03] sm:h-56"
            loading="lazy"
          />
          <div className="absolute inset-0 bg-gradient-to-l from-black/70 via-black/40 to-transparent" />
          <div className="absolute inset-y-0 left-0 flex max-w-md flex-col justify-center p-6 transition duration-300 group-hover:translate-x-[-4px] sm:p-10">
            <p className="font-display text-xl font-semibold text-white sm:text-2xl">
              همه کالاها یک‌جا
            </p>
            <p className="mt-2 text-sm text-white/75">
              از موبایل تا لپ‌تاپ — برو به فروشگاه و شروع کن.
            </p>
          </div>
        </Link>
      </section>

      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <GuestFeedStrip />
      </div>

      {amazing.length > 0 && (
        <section className="border-y border-line/50 bg-panel/60">
          <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold text-fg">
                  پیشنهادهای ویژه
                </h2>
                <p className="mt-1 text-xs text-mute">
                  منتخب موجودی انبار و کالاهای برجسته
                </p>
              </div>
              <Link href="/shop" className="text-xs text-accent hover:underline">
                مشاهده همه
              </Link>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {amazing.map((p) => (
                <ProductCard key={`amz-${p.id}`} product={p} />
              ))}
            </div>
          </div>
        </section>
      )}

      {inStock.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold text-fg">
                موجود در انبار
              </h2>
              <p className="mt-1 text-xs text-mute">آماده ارسال سریع</p>
            </div>
            <Link href="/shop" className="text-xs text-accent hover:underline">
              برو به فروشگاه
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {inStock.map((p) => (
              <ProductCard key={`stk-${p.id}`} product={p} />
            ))}
          </div>
        </section>
      )}

      <section className="border-t border-line/60 bg-ink">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-12 sm:flex-row sm:items-center sm:px-6">
          <div>
            <p className="font-display text-xl font-semibold text-fg">
              آماده خرید هستید؟
            </p>
            <p className="mt-1 text-sm text-mute">
              ورود فقط برای ثبت سفارش لازم است؛ گشت‌وگذار آزاد است.
            </p>
          </div>
          <Link
            href="/shop"
            className="inline-flex rounded-xl bg-warm px-6 py-3 text-sm font-semibold text-white shadow-glow-warm transition hover:scale-[1.02] hover:bg-warm-dim active:scale-[0.99]"
          >
            شروع خرید
          </Link>
        </div>
      </section>
    </AppShell>
  );
}
