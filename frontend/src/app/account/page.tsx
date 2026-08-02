"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

type Me = {
  authenticated: boolean;
  guestSessionId: string;
  user: {
    id: string;
    email: string | null;
    phone: string | null;
  } | null;
};

export default function AccountPage() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const data = await api.me();
        setMe(data);
      } catch (e) {
        setError(e instanceof Error ? e.message : "بارگذاری ناموفق بود");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function logout() {
    await api.logout();
    router.push("/auth");
    router.refresh();
  }

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-line/60 bg-ink/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5">
          <a href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent font-display text-sm font-bold text-ink">
              P
            </span>
            <span className="font-display text-sm font-semibold">Pouya Cloud</span>
          </a>
          <a href="/" className="text-sm text-mute hover:text-white">
            بازگشت به فروشگاه
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-lg px-5 py-12">
        {loading && <p className="text-sm text-mute">در حال بارگذاری…</p>}
        {error && (
          <div className="glass rounded-2xl p-6 text-sm text-red-300">{error}</div>
        )}
        {!loading && !error && !me?.authenticated && (
          <div className="glass animate-in rounded-[28px] p-8 text-center">
            <h1 className="text-xl font-semibold">هنوز وارد نشده‌اید</h1>
            <p className="mt-2 text-sm text-mute">برای دیدن حساب، وارد شوید.</p>
            <a href="/auth" className="btn-primary mt-6 inline-block max-w-xs">
              ورود
            </a>
          </div>
        )}
        {!loading && me?.authenticated && (
          <div className="glass animate-in shadow-soft rounded-[28px] p-8">
            <h1 className="text-2xl font-semibold">حساب من</h1>
            <dl className="mt-6 space-y-4 text-sm">
              <div className="flex justify-between gap-3 border-b border-line/60 pb-3">
                <dt className="text-mute">ایمیل</dt>
                <dd dir="ltr">{me.user?.email || "—"}</dd>
              </div>
              <div className="flex justify-between gap-3 border-b border-line/60 pb-3">
                <dt className="text-mute">موبایل</dt>
                <dd dir="ltr">{me.user?.phone || "—"}</dd>
              </div>
            </dl>
            <button onClick={logout} className="btn-ghost mt-8 w-full">
              خروج از حساب
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
