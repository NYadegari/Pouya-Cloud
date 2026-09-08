"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { ThemeToggle } from "@/components/ThemeToggle";

export default function SellerApplyPage() {
  const [shopName, setShopName] = useState("");
  const [contactName, setContactName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.adminSubmitSellerApplication({
        shopName: shopName.trim(),
        contactName: contactName.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        note: note.trim() || undefined,
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ثبت درخواست ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-ink px-5 py-12 text-fg">
      <div className="absolute left-4 top-4 z-20 sm:left-6 sm:top-6">
        <ThemeToggle />
      </div>
      <div className="animate-in w-full max-w-lg space-y-6">
        <div className="text-center">
          <Link
            href="/staff/login"
            className="mb-6 inline-flex items-center gap-3"
          >
            <span className="brand-mark h-10 w-10 rounded-2xl text-lg">
              P
            </span>
            <span className="font-display text-xl font-semibold text-fg">Pouya Cloud</span>
          </Link>
          {!done && (
            <>
              <p className="eyebrow mb-2">همکاری با پویا کلود</p>
              <h1 className="font-display text-3xl font-semibold tracking-tight">
                درخواست سوپرفروشنده
              </h1>
              <p className="mt-2 text-sm text-mute">
                پس از تأیید ادمین، نام کاربری و رمز با پیامک به موبایل شما ارسال
                می‌شود.
              </p>
            </>
          )}
        </div>

        {done ? (
          <div className="glass space-y-5 p-6 text-center sm:p-8">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-warm/15 text-xl text-warm shadow-glow-warm">
              ✓
            </div>
            <div className="space-y-2">
              <h1 className="font-display text-2xl font-semibold text-fg">
                درخواست شما ثبت شد
              </h1>
              <p className="mx-auto max-w-sm text-sm leading-relaxed text-mute">
                پس از تأیید، اطلاعات ورود با پیامک به شماره موبایل ثبت‌شده ارسال
                می‌شود.
              </p>
            </div>
            <Link
              href="/staff/login"
              className="btn-warm"
            >
              رفتن به ورود کارکنان
            </Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="glass space-y-4 p-6 sm:p-8">
            {error && <p className="alert-error text-right">{error}</p>}
            <label className="block space-y-2 text-sm text-right">
              <span className="text-mute">نام فروشگاه</span>
              <input
                className="input-field"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                required
                minLength={2}
              />
            </label>
            <label className="block space-y-2 text-sm text-right">
              <span className="text-mute">نام مسئول</span>
              <input
                className="input-field"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                required
                minLength={2}
              />
            </label>
            <label className="block space-y-2 text-sm text-right">
              <span className="text-mute">موبایل (برای دریافت رمز)</span>
              <input
                className="input-field"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                dir="ltr"
                required
                placeholder="0912xxxxxxx"
                inputMode="tel"
              />
            </label>
            <label className="block space-y-2 text-sm text-right">
              <span className="text-mute">ایمیل</span>
              <input
                className="input-field"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                dir="ltr"
              />
            </label>
            <label className="block space-y-2 text-sm text-right">
              <span className="text-mute">توضیح کوتاه</span>
              <textarea
                className="input-field min-h-[100px]"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="btn-warm"
            >
              {busy ? "در حال ارسال…" : "ثبت درخواست"}
            </button>
          </form>
        )}

        <p className="text-center text-xs text-mute">
          <Link href="/staff/login" className="hover:text-fg">
            ← بازگشت به ورود
          </Link>
        </p>
      </div>
    </div>
  );
}
