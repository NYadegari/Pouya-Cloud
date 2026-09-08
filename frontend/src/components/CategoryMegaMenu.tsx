"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { IconMenu } from "@/components/icons";
import type { Category } from "@/lib/format";
import { recentAffinity } from "@/lib/recentSearches";

/** Frontend-only mega columns (no backend). Links still use existing shop filters. */
const MEGA_COLUMNS: Record<
  string,
  { title: string; links: { label: string; q?: string }[] }[]
> = {
  phones: [
    {
      title: "بر اساس برند",
      links: [
        { label: "آیفون (اپل)", q: "آیفون" },
        { label: "سامسونگ", q: "سامسونگ" },
        { label: "شیائومی", q: "شیائومی" },
        { label: "پوکو", q: "پوکو" },
      ],
    },
    {
      title: "بازه کاربردی",
      links: [
        { label: "پرچمدار", q: "پرچمدار" },
        { label: "میان‌رده", q: "میان‌رده" },
        { label: "اقتصادی", q: "اقتصادی" },
        { label: "تاشو", q: "تاشو" },
      ],
    },
  ],
  tablets: [
    {
      title: "بر اساس برند",
      links: [
        { label: "آیپد", q: "آیپد" },
        { label: "سامسونگ", q: "تبلت سامسونگ" },
        { label: "شیائومی", q: "تبلت شیائومی" },
      ],
    },
  ],
  laptops: [
    {
      title: "بر اساس برند",
      links: [
        { label: "مک‌بوک", q: "مک‌بوک" },
        { label: "لنوو", q: "لپ‌تاپ لنوو" },
        { label: "ایسوس", q: "لپ‌تاپ ایسوس" },
        { label: "اچ‌پی", q: "لپ‌تاپ اچ‌پی" },
      ],
    },
    {
      title: "کاربری",
      links: [
        { label: "دانشجویی", q: "لپ‌تاپ دانشجویی" },
        { label: "گیمینگ", q: "لپ‌تاپ گیمینگ" },
      ],
    },
  ],
  wearables: [
    {
      title: "انواع",
      links: [
        { label: "اپل واچ", q: "اپل واچ" },
        { label: "گلکسی واچ", q: "گلکسی واچ" },
        { label: "مچ‌بند", q: "مچ‌بند" },
      ],
    },
  ],
  audio: [
    {
      title: "انواع",
      links: [
        { label: "ایرپادز", q: "ایرپادز" },
        { label: "هدفون", q: "هدفون" },
        { label: "اسپیکر", q: "اسپیکر" },
      ],
    },
  ],
  tv: [
    {
      title: "بر اساس برند",
      links: [
        { label: "سامسونگ", q: "تلویزیون سامسونگ" },
        { label: "ال‌جی", q: "تلویزیون ال‌جی" },
        { label: "شیائومی", q: "تلویزیون شیائومی" },
      ],
    },
  ],
  home: [
    {
      title: "انواع",
      links: [
        { label: "خانه هوشمند", q: "خانه هوشمند" },
        { label: "جارو رباتیک", q: "جارو رباتیک" },
      ],
    },
  ],
  accessories: [
    {
      title: "انواع",
      links: [
        { label: "شارژر", q: "شارژر" },
        { label: "کاور", q: "کاور" },
        { label: "پاوربانک", q: "پاوربانک" },
      ],
    },
  ],
};

function shopHref(categoryKey: string, q?: string) {
  const params = new URLSearchParams();
  params.set("category", categoryKey);
  if (q?.trim()) params.set("q", q.trim());
  return `/shop?${params.toString()}`;
}

type Props = {
  /** Compact trigger style for mobile drawer */
  mobile?: boolean;
  onNavigate?: () => void;
};

export function CategoryMegaMenu({ mobile, onNavigate }: Props) {
  const [open, setOpen] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    api
      .categories()
      .then((data) => {
        const list = (data.categories || []) as Category[];
        setCategories(list);
        if (list[0]) setActiveKey(list[0].key);
      })
      .catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function clearClose() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
  }

  function scheduleClose() {
    clearClose();
    closeTimer.current = setTimeout(() => setOpen(false), 180);
  }

  const active = categories.find((c) => c.key === activeKey) || categories[0];
  const columns = active ? MEGA_COLUMNS[active.key] || [] : [];

  function remember(key: string) {
    recentAffinity.rememberCategory(key);
    onNavigate?.();
    setOpen(false);
  }

  if (mobile) {
    return (
      <div className="space-y-1">
        <p className="px-3 pb-1 text-[11px] font-medium text-mute">
          دسته‌بندی کالاها
        </p>
        {categories.map((c) => (
          <Link
            key={c.key}
            href={shopHref(c.key)}
            onClick={() => remember(c.key)}
            className="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm text-mute hover:bg-ink hover:text-fg"
          >
            <span>{c.label}</span>
            <span className="text-[11px] opacity-60" dir="ltr">
              {c.count}
            </span>
          </Link>
        ))}
      </div>
    );
  }

  return (
    <div
      ref={wrapRef}
      className="relative"
      onMouseEnter={() => {
        clearClose();
        setOpen(true);
      }}
      onMouseLeave={scheduleClose}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] transition ${
          open
            ? "bg-warm/10 font-medium text-warm"
            : "text-mute hover:bg-ink hover:text-fg"
        }`}
        aria-expanded={open}
        aria-haspopup="true"
      >
        <IconMenu className="h-4 w-4" />
        دسته‌بندی کالاها
      </button>

      {open && categories.length > 0 && (
        <div className="absolute right-0 top-full z-50 mt-1 w-[min(920px,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-line/80 bg-panel shadow-soft">
          <div className="flex min-h-[320px]">
            {/* RTL: categories rail on the right */}
            <aside className="w-52 shrink-0 border-l border-line/70 bg-ink/40 py-2">
              {categories.map((c) => {
                const isActive = c.key === active?.key;
                return (
                  <button
                    key={c.key}
                    type="button"
                    onMouseEnter={() => setActiveKey(c.key)}
                    onFocus={() => setActiveKey(c.key)}
                    className={`flex w-full items-center justify-between px-4 py-2.5 text-right text-[13px] transition ${
                      isActive
                        ? "bg-panel font-medium text-warm"
                        : "text-mute hover:bg-panel/80 hover:text-fg"
                    }`}
                  >
                    <span>{c.label}</span>
                    <span className="text-[10px] opacity-55" dir="ltr">
                      {c.count}
                    </span>
                  </button>
                );
              })}
            </aside>

            <div className="min-w-0 flex-1 p-5">
              {active && (
                <>
                  <Link
                    href={shopHref(active.key)}
                    onClick={() => remember(active.key)}
                    className="mb-5 inline-flex items-center gap-1 text-sm font-semibold text-fg transition hover:text-warm"
                  >
                    همه محصولات {active.label}
                    <span aria-hidden>‹</span>
                  </Link>

                  {columns.length > 0 ? (
                    <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
                      {columns.map((col) => (
                        <div key={col.title} className="space-y-2.5">
                          <p className="flex items-center gap-2 text-[13px] font-semibold text-fg">
                            <span className="h-4 w-0.5 rounded-full bg-warm" />
                            {col.title}
                          </p>
                          <ul className="space-y-1.5">
                            {col.links.map((link) => (
                              <li key={link.label}>
                                <Link
                                  href={shopHref(active.key, link.q)}
                                  onClick={() => remember(active.key)}
                                  className="block text-[13px] text-mute transition hover:text-warm"
                                >
                                  {link.label}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-mute">
                      برای دیدن نتایج، روی «همه محصولات {active.label}» کلیک
                      کنید.
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
