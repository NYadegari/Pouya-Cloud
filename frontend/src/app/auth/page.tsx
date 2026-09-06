"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { api } from "@/lib/api";
import { setCachedAuthenticated } from "@/lib/authCache";

type Mode = "login" | "signup";
type Channel = "phone" | "email";

function AuthForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialMode =
    searchParams.get("mode") === "signup" ? "signup" : "login";

  const [mode, setMode] = useState<Mode>(initialMode);
  const [channel, setChannel] = useState<Channel>("phone");
  const [identifier, setIdentifier] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"identify" | "verify">("identify");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const title = useMemo(() => {
    if (step === "verify") return "کد تأیید را وارد کنید";
    return mode === "login" ? "ورود به حساب" : "ساخت حساب جدید";
  }, [mode, step]);

  const subtitle = useMemo(() => {
    if (step === "verify") {
      return `کد یک‌بارمصرف به ${identifier} ارسال شد.`;
    }
    return mode === "login"
      ? "با ایمیل یا موبایل وارد شوید — بدون رمز عبور."
      : "ثبت‌نام سریع با ایمیل یا موبایل و کد تأیید.";
  }, [mode, step, identifier]);

  async function onRequestOtp(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const body =
        channel === "email"
          ? { email: identifier.trim() }
          : { phone: identifier.trim() };
      const res = await api.requestOtp(body);
      setStep("verify");
      await api.track("otp_requested", { channel: res.channel, mode });
    } catch (err) {
      setError(err instanceof Error ? err.message : "ارسال کد ناموفق بود");
    } finally {
      setLoading(false);
    }
  }

  async function onVerify(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const body =
        channel === "email"
          ? { email: identifier.trim(), code: code.trim() }
          : { phone: identifier.trim(), code: code.trim() };
      const res =
        mode === "signup" ? await api.register(body) : await api.login(body);
      await api.track("otp_verified", { isNew: res.isNew, mode: res.mode });
      setCachedAuthenticated(true);
      window.dispatchEvent(new Event("pc-auth-changed"));
      const next = searchParams.get("next") || "/shop";
      router.push(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تأیید کد ناموفق بود");
    } finally {
      setLoading(false);
    }
  }

  function switchMode(next: Mode) {
    setMode(next);
    setStep("identify");
    setCode("");
    setError(null);
  }

  return (
    <div className="relative flex min-h-screen">
      {/* Atmosphere */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-24 top-1/4 h-72 w-72 rounded-full bg-accent/10 blur-3xl" />
        <div className="absolute -right-16 bottom-0 h-80 w-80 rounded-full bg-warm/5 blur-3xl" />
      </div>

      {/* Brand panel */}
      <aside className="relative hidden w-[42%] flex-col justify-between overflow-hidden border-l border-line/60 bg-sidebar p-10 lg:flex xl:w-[46%]">
        <div
          className="absolute inset-0 opacity-40"
          style={{
            backgroundImage:
              "linear-gradient(145deg, rgba(14,165,233,0.18) 0%, transparent 45%), url(\"data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%230ea5e9' fill-opacity='0.04'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E\")",
          }}
        />
        <div className="relative animate-in">
          <a href="/shop" className="inline-flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent font-display text-lg font-bold text-white">
              P
            </span>
            <span className="font-display text-xl font-semibold tracking-tight">
              Pouya Cloud
            </span>
          </a>
        </div>
        <div className="relative max-w-md animate-in-delay space-y-4">
          <h2 className="font-display text-4xl font-semibold leading-tight tracking-tight xl:text-5xl">
            فروشگاه هوشمند
            <span className="mt-2 block text-mute">برای خرید بهتر</span>
          </h2>
          <p className="text-base leading-relaxed text-mute">
            جست‌وجوی معنایی، پیشنهاد هوشمند و مقایسه قیمت — همه در یک جا.
          </p>
        </div>
        <p className="relative text-xs text-mute/70">© {new Date().getFullYear()} Pouya Cloud</p>
      </aside>

      {/* Form panel */}
      <main className="relative flex flex-1 items-center justify-center px-5 py-12 sm:px-8">
        <div className="w-full max-w-[420px] animate-in">
          <div className="mb-8 flex items-center justify-between lg:hidden">
            <a href="/shop" className="inline-flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent font-display text-sm font-bold text-white">
                P
              </span>
              <span className="font-display text-base font-semibold">Pouya Cloud</span>
            </a>
            <a href="/shop" className="text-sm text-mute hover:text-white">
              ادامه بدون حساب
            </a>
          </div>

          <div className="glass shadow-soft rounded-[28px] p-7 sm:p-8">
            {/* Login / Signup switch */}
            {step === "identify" && (
              <div className="mb-7 grid grid-cols-2 gap-1 rounded-2xl bg-ink/70 p-1">
                {(
                  [
                    { id: "login", label: "ورود" },
                    { id: "signup", label: "ثبت‌نام" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => switchMode(t.id)}
                    className={`rounded-xl py-2.5 text-sm font-medium transition ${
                      mode === t.id
                        ? "bg-accent text-white shadow-sm"
                        : "text-mute hover:text-white"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            )}

            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            <p className="mt-2 text-sm leading-relaxed text-mute">{subtitle}</p>

            {step === "identify" && (
              <form onSubmit={onRequestOtp} className="mt-8 space-y-5">
                <div className="flex gap-2">
                  {(
                    [
                      { id: "phone", label: "موبایل" },
                      { id: "email", label: "ایمیل" },
                    ] as const
                  ).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setChannel(c.id)}
                      className={`rounded-full px-4 py-1.5 text-xs font-medium transition ${
                        channel === c.id
                          ? "bg-white/10 text-white ring-1 ring-accent/40"
                          : "text-mute hover:text-white"
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>

                <label className="block space-y-2">
                  <span className="text-xs font-medium text-mute">
                    {channel === "email" ? "آدرس ایمیل" : "شماره موبایل"}
                  </span>
                  <input
                    required
                    dir={channel === "email" ? "ltr" : "ltr"}
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={
                      channel === "email" ? "you@example.com" : "0912…"
                    }
                    className="input-field text-left"
                    autoComplete={channel === "email" ? "email" : "tel"}
                  />
                </label>

                <button disabled={loading} className="btn-primary">
                  {loading ? "در حال ارسال…" : "ارسال کد تأیید"}
                </button>
              </form>
            )}

            {step === "verify" && (
              <form onSubmit={onVerify} className="mt-8 space-y-5">
                <button
                  type="button"
                  className="text-sm text-accent hover:underline"
                  onClick={() => {
                    setStep("identify");
                    setCode("");
                    setError(null);
                  }}
                >
                  ← تغییر {channel === "email" ? "ایمیل" : "شماره"}
                </button>

                <label className="block space-y-2">
                  <span className="text-xs font-medium text-mute">کد ۶ رقمی</span>
                  <input
                    required
                    inputMode="numeric"
                    dir="ltr"
                    value={code}
                    onChange={(e) =>
                      setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    placeholder="······"
                    className="input-field text-center font-mono text-xl tracking-[0.4em]"
                    autoComplete="one-time-code"
                  />
                </label>

                <button disabled={loading} className="btn-primary">
                  {loading
                    ? "در حال تأیید…"
                    : mode === "login"
                      ? "ورود به فروشگاه"
                      : "تکمیل ثبت‌نام"}
                </button>
              </form>
            )}

            {error && (
              <p className="mt-5 rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                {error}
              </p>
            )}
          </div>

          <p className="mt-6 text-center text-xs text-mute">
            ورود فقط برای ثبت سفارش لازم است.{" "}
            <a href="/shop" className="text-accent hover:underline">
              ادامه در فروشگاه بدون حساب
            </a>
          </p>
        </div>
      </main>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-mute">
          در حال بارگذاری…
        </div>
      }
    >
      <AuthForm />
    </Suspense>
  );
}
