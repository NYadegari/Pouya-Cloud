"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { labelFromUser, setCachedAuthenticated, setCachedUserLabel } from "@/lib/authCache";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";

type SessionRow = {
  id: string;
  userAgent: string | null;
  ip: string | null;
  createdAt: string;
  lastSeenAt: string;
  revokedAt: string | null;
  current: boolean;
};

type Completeness = {
  complete: boolean;
  missing: string[];
  required: string[];
  optional: string[];
};

type Me = {
  authenticated: boolean;
  guestSessionId: string;
  user: {
    id: string;
    email: string | null;
    phone: string | null;
    firstName: string | null;
    lastName: string | null;
    address: string | null;
    postalCode: string | null;
    landline: string | null;
  } | null;
  profileCompleteness: Completeness | null;
};

const MISSING_LABELS: Record<string, string> = {
  firstName: "نام",
  lastName: "نام خانوادگی",
  address: "آدرس",
  postalCode: "کد پستی",
  phone: "شماره موبایل",
};

export default function AccountPage() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [landline, setLandline] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [address, setAddress] = useState("");

  const [identity, setIdentity] = useState("");
  const [identityChannel, setIdentityChannel] = useState<"email" | "phone">(
    "phone"
  );
  const [identityCode, setIdentityCode] = useState("");
  const [identityStep, setIdentityStep] = useState<"idle" | "code">("idle");

  const missingLabels = useMemo(() => {
    const missing = me?.profileCompleteness?.missing || [];
    return missing.map((k) => MISSING_LABELS[k] || k);
  }, [me]);

  function fillForm(data: Me) {
    setFirstName(data.user?.firstName || "");
    setLastName(data.user?.lastName || "");
    setPhone(data.user?.phone || "");
    setEmail(data.user?.email || "");
    setLandline(data.user?.landline || "");
    setPostalCode(data.user?.postalCode || "");
    setAddress(data.user?.address || "");
  }

  async function load() {
    setLoading(true);
    try {
      const data = await api.me();
      setMe(data);
      fillForm(data);
      setError(null);
      if (data.authenticated) {
        setCachedAuthenticated(true, labelFromUser(data.user));
        const s = await api.listSessions();
        setSessions(s.sessions || []);
      } else {
        setCachedAuthenticated(false);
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
    setCachedAuthenticated(false);
    window.dispatchEvent(new Event("pc-auth-changed"));
    router.push("/shop");
    router.refresh();
  }

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const payload: Record<string, string | null> = {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        address: address.trim(),
        postalCode: postalCode.trim(),
        phone: phone.trim(),
        landline: landline.trim() || null,
      };
      if (email.trim()) payload.email = email.trim();
      else payload.email = null;

      const res = await api.updateProfile(payload);
      setMe((prev) =>
        prev
          ? {
              ...prev,
              user: res.user,
              profileCompleteness: res.profileCompleteness,
            }
          : prev
      );
      fillForm({ ...me!, user: res.user, profileCompleteness: res.profileCompleteness });
      setCachedUserLabel(labelFromUser(res.user));
      setInfo(
        res.profileCompleteness?.complete
          ? "اطلاعات حساب کامل شد و ذخیره گردید."
          : "ذخیره شد. هنوز چند فیلد اجباری ناقص است."
      );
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
      const res = await api.confirmIdentityChange(body);
      setIdentityStep("idle");
      setIdentity("");
      setIdentityCode("");
      setInfo("هویت تأیید و ذخیره شد.");
      setMe((prev) =>
        prev
          ? {
              ...prev,
              user: res.user,
              profileCompleteness: res.profileCompleteness,
            }
          : prev
      );
      if (res.user?.phone) setPhone(res.user.phone);
      if (res.user?.email) setEmail(res.user.email);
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
    setCachedAuthenticated(false);
    window.dispatchEvent(new Event("pc-auth-changed"));
    router.push("/shop");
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
    setCachedAuthenticated(false);
    window.dispatchEvent(new Event("pc-auth-changed"));
    router.push("/shop");
  }

  return (
    <AppShell active="account">
      <PageHeader title="حساب من" description="مدیریت پروفایل، نشست‌ها و اطلاعات تماس" />

      <div className="mx-auto max-w-lg space-y-5">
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
            <p className="mt-2 text-sm text-mute">
              فروشگاه را بدون حساب ببینید؛ ورود برای مدیریت حساب و ثبت سفارش است.
            </p>
            <div className="mt-6 flex flex-col items-center gap-3">
              <a href="/auth?next=/account" className="btn-primary inline-block max-w-xs">
                ورود
              </a>
              <a href="/shop" className="text-sm text-accent hover:underline">
                ادامه در فروشگاه
              </a>
            </div>
          </div>
        )}

        {!loading && me?.authenticated && (
          <>
            {me.profileCompleteness && !me.profileCompleteness.complete && (
              <div className="animate-in rounded-[24px] border border-amber-500/35 bg-amber-500/10 px-5 py-4">
                <p className="text-sm font-semibold text-amber-200">
                  اطلاعات حساب ناقص است
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-amber-100/80">
                  برای ثبت سفارش و تجربهٔ کامل فروشگاه، لطفاً اطلاعات زیر را کامل
                  کنید
                  {missingLabels.length > 0
                    ? `: ${missingLabels.join("، ")}`
                    : "."}
                </p>
              </div>
            )}

            {me.profileCompleteness?.complete && (
              <div className="rounded-[24px] border border-accent/30 bg-accent/5 px-5 py-3 text-sm text-accent">
                اطلاعات ضروری حساب کامل است.
              </div>
            )}

            <div className="glass animate-in shadow-soft rounded-[28px] p-7 sm:p-8">
              <h1 className="text-2xl font-semibold">تکمیل اطلاعات حساب</h1>
              <p className="mt-2 text-sm text-mute">
                موبایل اجباری است؛ ایمیل و تلفن ثابت اختیاری‌اند.
              </p>

              <form onSubmit={saveProfile} className="mt-6 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block space-y-2">
                    <span className="text-xs text-mute">نام *</span>
                    <input
                      required
                      className="input-field"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="نگار"
                    />
                  </label>
                  <label className="block space-y-2">
                    <span className="text-xs text-mute">نام خانوادگی *</span>
                    <input
                      required
                      className="input-field"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="یادگاری"
                    />
                  </label>
                </div>

                <label className="block space-y-2">
                  <span className="text-xs text-mute">شماره موبایل *</span>
                  <input
                    required
                    dir="ltr"
                    className="input-field text-left"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0912…"
                    inputMode="tel"
                  />
                </label>

                <label className="block space-y-2">
                  <span className="text-xs text-mute">ایمیل (اختیاری)</span>
                  <input
                    dir="ltr"
                    className="input-field text-left"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    type="email"
                  />
                </label>

                <label className="block space-y-2">
                  <span className="text-xs text-mute">تلفن ثابت (اختیاری)</span>
                  <input
                    dir="ltr"
                    className="input-field text-left"
                    value={landline}
                    onChange={(e) => setLandline(e.target.value)}
                    placeholder="021…"
                    inputMode="tel"
                  />
                </label>

                <label className="block space-y-2">
                  <span className="text-xs text-mute">کد پستی *</span>
                  <input
                    required
                    dir="ltr"
                    className="input-field text-left"
                    value={postalCode}
                    onChange={(e) =>
                      setPostalCode(e.target.value.replace(/\D/g, "").slice(0, 10))
                    }
                    placeholder="۱۰ رقم"
                    inputMode="numeric"
                  />
                </label>

                <label className="block space-y-2">
                  <span className="text-xs text-mute">آدرس *</span>
                  <textarea
                    required
                    className="input-field min-h-[96px] resize-y"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="استان، شهر، خیابان، پلاک، واحد…"
                  />
                </label>

                <button disabled={busy} className="btn-primary">
                  {busy ? "در حال ذخیره…" : "ذخیره اطلاعات"}
                </button>
              </form>
            </div>

            <div className="glass rounded-[28px] p-8">
              <h2 className="text-lg font-semibold">تأیید موبایل / ایمیل با OTP</h2>
              <p className="mt-1 text-sm text-mute">
                برای عوض کردن امن موبایل یا ایمیل، کد تأیید بفرستید.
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
                            ? "bg-accent/10 text-fg ring-1 ring-accent/40 text-fg"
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
                    تأیید هویت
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

            <div className="glass space-y-3 rounded-[28px] p-8">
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
      </div>
    </AppShell>
  );
}
