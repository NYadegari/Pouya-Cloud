"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

type SessionRow = {
  id: string;
  userAgent: string | null;
  ip: string | null;
  createdAt: string;
  lastSeenAt: string;
  revokedAt: string | null;
  current: boolean;
};

type Me = {
  authenticated: boolean;
  guestSessionId: string;
  user: {
    id: string;
    email: string | null;
    phone: string | null;
  } | null;
  profile: {
    preferences: Record<string, unknown>;
  } | null;
};

export default function AccountPage() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [displayName, setDisplayName] = useState("");
  const [identity, setIdentity] = useState("");
  const [identityChannel, setIdentityChannel] = useState<"email" | "phone">(
    "phone"
  );
  const [identityCode, setIdentityCode] = useState("");
  const [identityStep, setIdentityStep] = useState<"idle" | "code">("idle");
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const data = await api.me();
      setMe(data);
      setDisplayName(String(data.profile?.preferences?.displayName || ""));
      setError(null);
      if (data.authenticated) {
        const s = await api.listSessions();
        setSessions(s.sessions || []);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "بارگذاری ناموفق بود");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function logout() {
    await api.logout();
    router.push("/auth");
    router.refresh();
  }

  async function savePrefs(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.updatePreferences({ displayName: displayName.trim() });
      setInfo("ترجیحات ذخیره شد.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "ذخیره ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

  async function requestIdentity(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const body =
        identityChannel === "email"
          ? { email: identity.trim() }
          : { phone: identity.trim() };
      await api.requestIdentityChange(body);
      setIdentityStep("code");
      setInfo("کد تأیید به مقصد جدید ارسال شد.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "ارسال کد ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

  async function confirmIdentity(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body =
        identityChannel === "email"
          ? { email: identity.trim(), code: identityCode.trim() }
          : { phone: identity.trim(), code: identityCode.trim() };
      await api.confirmIdentityChange(body);
      setIdentityStep("idle");
      setIdentity("");
      setIdentityCode("");
      setInfo("هویت حساب به‌روز شد.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تأیید ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

  async function revokeAll() {
    if (!confirm("از همهٔ دستگاه‌ها خارج می‌شوید؟")) return;
    await api.revokeAllSessions();
    router.push("/auth");
  }

  async function exportData() {
    const data = await api.exportData();
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "pouya-cloud-export.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function deleteAccount() {
    if (!confirm("حساب برای همیشه حذف شود؟ این عمل برگشت‌پذیر نیست.")) return;
    await api.deleteAccount();
    router.push("/auth");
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

      <main className="mx-auto max-w-lg space-y-5 px-5 py-12">
        {loading && <p className="text-sm text-mute">در حال بارگذاری…</p>}
        {error && (
          <div className="rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        )}
        {info && (
          <div className="rounded-2xl border border-accent/25 bg-accent/5 px-4 py-3 text-sm text-accent">
            {info}
          </div>
        )}

        {!loading && !me?.authenticated && (
          <div className="glass animate-in rounded-[28px] p-8 text-center">
            <h1 className="text-xl font-semibold">هنوز وارد نشده‌اید</h1>
            <p className="mt-2 text-sm text-mute">برای مدیریت حساب، وارد شوید.</p>
            <a href="/auth" className="btn-primary mt-6 inline-block max-w-xs">
              ورود
            </a>
          </div>
        )}

        {!loading && me?.authenticated && (
          <>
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

              <form onSubmit={savePrefs} className="mt-6 space-y-3">
                <label className="block space-y-2">
                  <span className="text-xs text-mute">نام نمایشی</span>
                  <input
                    className="input-field"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="مثلاً نگار"
                  />
                </label>
                <button disabled={busy} className="btn-primary">
                  ذخیره ترجیحات
                </button>
              </form>
            </div>

            <div className="glass rounded-[28px] p-8">
              <h2 className="text-lg font-semibold">تغییر ایمیل / موبایل</h2>
              <p className="mt-1 text-sm text-mute">
                طبق قوانین فاز ۰، هویت حساب فقط یکی از ایمیل یا موبایل است.
              </p>
              {identityStep === "idle" ? (
                <form onSubmit={requestIdentity} className="mt-5 space-y-3">
                  <div className="flex gap-2">
                    {(["phone", "email"] as const).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setIdentityChannel(c)}
                        className={`rounded-full px-4 py-1.5 text-xs ${
                          identityChannel === c
                            ? "bg-white/10 text-white ring-1 ring-accent/40"
                            : "text-mute"
                        }`}
                      >
                        {c === "phone" ? "موبایل" : "ایمیل"}
                      </button>
                    ))}
                  </div>
                  <input
                    required
                    dir="ltr"
                    className="input-field text-left"
                    value={identity}
                    onChange={(e) => setIdentity(e.target.value)}
                    placeholder={
                      identityChannel === "email" ? "you@example.com" : "0912…"
                    }
                  />
                  <button disabled={busy} className="btn-primary">
                    ارسال کد تأیید
                  </button>
                </form>
              ) : (
                <form onSubmit={confirmIdentity} className="mt-5 space-y-3">
                  <input
                    required
                    dir="ltr"
                    className="input-field text-center font-mono tracking-[0.3em]"
                    value={identityCode}
                    onChange={(e) => setIdentityCode(e.target.value)}
                    placeholder="کد ۶ رقمی"
                  />
                  <button disabled={busy} className="btn-primary">
                    تأیید و جایگزینی هویت
                  </button>
                </form>
              )}
            </div>

            <div className="glass rounded-[28px] p-8">
              <h2 className="text-lg font-semibold">نشست‌های فعال</h2>
              <ul className="mt-4 space-y-3 text-sm">
                {sessions.map((s) => (
                  <li
                    key={s.id}
                    className="rounded-2xl border border-line/70 px-3 py-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-mute">
                        {s.current ? "همین دستگاه" : "دستگاه دیگر"}
                      </span>
                      <span className="text-xs text-mute" dir="ltr">
                        {new Date(s.lastSeenAt).toLocaleString("fa-IR")}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-mute" dir="ltr">
                      {s.userAgent || "—"}
                    </p>
                    {!s.revokedAt && !s.current && (
                      <button
                        className="mt-2 text-xs text-red-300 hover:underline"
                        onClick={async () => {
                          await api.revokeSession(s.id);
                          await load();
                        }}
                      >
                        قطع نشست
                      </button>
                    )}
                  </li>
                ))}
                {sessions.length === 0 && (
                  <li className="text-mute">نشستی ثبت نشده.</li>
                )}
              </ul>
              <button onClick={revokeAll} className="btn-ghost mt-5 w-full">
                خروج از همه دستگاه‌ها
              </button>
            </div>

            <div className="glass rounded-[28px] p-8 space-y-3">
              <button onClick={exportData} className="btn-ghost w-full">
                دانلود خروجی دادهٔ حساب
              </button>
              <button onClick={logout} className="btn-ghost w-full">
                خروج از این دستگاه
              </button>
              <button
                onClick={deleteAccount}
                className="w-full rounded-2xl border border-red-500/30 py-3 text-sm text-red-300 hover:bg-red-500/10"
              >
                حذف حساب
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
