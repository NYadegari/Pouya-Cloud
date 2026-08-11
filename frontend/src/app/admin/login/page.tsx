"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

export default function AdminLoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.adminLogin({ username, password });
      router.replace("/admin");
    } catch (err) {
      setError(err instanceof Error ? err.message : "ورود ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-5 py-12">
      <div className="animate-in w-full max-w-md space-y-6">
        <div className="text-center">
          <p className="mb-2 text-sm font-medium text-accent">Pouya Cloud</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight">
            ورود کارکنان
          </h1>
          <p className="mt-2 text-sm text-mute">
            فروشنده · پشتیبان · اپراتور · ادمین
          </p>
        </div>

        <form
          onSubmit={onSubmit}
          className="glass space-y-4 rounded-[28px] p-6 sm:p-8"
        >
          {error && (
            <p className="rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-sm text-red-300">
              {error}
            </p>
          )}
          <label className="block space-y-2 text-sm">
            <span className="text-mute">نام کاربری</span>
            <input
              className="input-field"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              dir="ltr"
            />
          </label>
          <label className="block space-y-2 text-sm">
            <span className="text-mute">رمز عبور</span>
            <input
              type="password"
              className="input-field"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              dir="ltr"
            />
          </label>
          <button type="submit" disabled={busy} className="btn-primary">
            {busy ? "در حال ورود…" : "ورود به پنل"}
          </button>
        </form>

        <p className="text-center text-sm text-mute">
          هنوز حساب کارکنان ندارید؟{" "}
          <a href="/admin/register" className="text-accent hover:underline">
            نقش را انتخاب کنید و ثبت‌نام کنید
          </a>
        </p>
        <p className="text-center text-xs text-mute">
          <a href="/shop" className="hover:text-white">
            ← بازگشت به فروشگاه
          </a>
        </p>
      </div>
    </div>
  );
}
