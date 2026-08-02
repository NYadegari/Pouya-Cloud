"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type Me = {
  authenticated: boolean;
  user: { id: string; email: string | null; phone: string | null } | null;
};

export default function ShopPage() {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        await api.track("shop_viewed", { path: "/" });
        const data = await api.me();
        setMe(data);
      } catch {
        setMe(null);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const name = me?.user?.phone || me?.user?.email || null;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-line/60 bg-ink/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5">
          <a href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent font-display text-sm font-bold text-ink">
              P
            </span>
            <span className="font-display text-sm font-semibold tracking-wide">
              Pouya Cloud
            </span>
          </a>
          <nav className="flex items-center gap-3 text-sm">
            <span className="rounded-full bg-accent/10 px-3 py-1 text-xs font-medium text-accent">
              فروشگاه
            </span>
            {me?.authenticated ? (
              <>
                <a href="/account" className="text-mute transition hover:text-white">
                  حساب من
                </a>
              </>
            ) : (
              <>
                <a href="/auth" className="text-mute transition hover:text-white">
                  ورود
                </a>
                <a
                  href="/auth?mode=signup"
                  className="rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-ink transition hover:bg-accent-dim"
                >
                  ثبت‌نام
                </a>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto flex max-w-5xl flex-col items-center px-5 py-20 text-center sm:py-28">
        <div className="animate-in max-w-lg">
          {loading ? (
            <p className="text-sm text-mute">در حال بارگذاری…</p>
          ) : me?.authenticated ? (
            <>
              <p className="mb-3 text-sm font-medium text-accent">خوش آمدید</p>
              <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">
                سلام{name ? "،" : ""}{" "}
                {name ? (
                  <span className="text-mute" dir="ltr">
                    {name}
                  </span>
                ) : null}
              </h1>
              <p className="mt-5 text-base leading-relaxed text-mute">
                فروشگاه پویا کلود به‌زودی اینجا پر از محصول می‌شود. فعلاً فقط
                می‌خواستیم بگوییم سلام!
              </p>
            </>
          ) : (
            <>
              <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">
                سلام
              </h1>
              <p className="mt-5 text-base leading-relaxed text-mute">
                به فروشگاه پویا کلود خوش آمدید. برای تجربه کامل، وارد حساب شوید
                یا ثبت‌نام کنید.
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <a
                  href="/auth"
                  className="rounded-2xl bg-accent px-6 py-3 text-sm font-semibold text-ink transition hover:bg-accent-dim"
                >
                  ورود
                </a>
                <a
                  href="/auth?mode=signup"
                  className="btn-ghost"
                >
                  ثبت‌نام
                </a>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
