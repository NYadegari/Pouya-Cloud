"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { ThemeToggle } from "@/components/ThemeToggle";

type RoleOption = { key: string; labelFa: string; needsShop?: boolean };

export default function StaffLoginPage() {
  const router = useRouter();
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [role, setRole] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .adminLoginRoles()
      .then((data) => {
        const list: RoleOption[] = data.roles || [];
        setRoles(list);
        if (list[0]) setRole(list[0].key);
      })
      .catch(() =>
        setError("بارگذاری نقش‌ها ناموفق بود. اتصال API را بررسی کنید.")
      );

    api
      .adminMe()
      .then((me) => {
        const path = me?.admin?.panelPath;
        if (path) router.replace(path);
      })
      .catch(() => {});
  }, [router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!role) {
      setError("نقش را انتخاب کنید");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api.adminLogin({ username, password, role });
      router.replace(res.panelPath || res.admin?.panelPath || "/staff/login");
    } catch (err) {
      setError(err instanceof Error ? err.message : "ورود ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative flex min-h-screen bg-ink text-fg">
      <div className="absolute left-4 top-4 z-20 sm:left-6 sm:top-6">
        <ThemeToggle />
      </div>
      <aside className="relative hidden w-[42%] flex-col justify-between overflow-hidden border-l border-line/60 bg-sidebar p-10 lg:flex">
        <div
          className="pointer-events-none absolute inset-0 opacity-80"
          aria-hidden
          style={{
            backgroundImage:
              "radial-gradient(ellipse 70% 50% at 20% 10%, rgba(249,115,22,0.18), transparent), radial-gradient(ellipse 60% 40% at 90% 90%, rgba(14,165,233,0.12), transparent)",
          }}
        />
        <a href="/staff/login" className="relative inline-flex items-center gap-3">
          <span className="brand-mark h-10 w-10 rounded-2xl text-lg">
            P
          </span>
          <span className="font-display text-xl font-semibold">Pouya Cloud</span>
        </a>
        <div className="relative max-w-md space-y-4">
          <h2 className="font-display text-4xl font-semibold leading-tight">
            پنل کارکنان
            <span className="mt-2 block text-mute">جدا از ورود مشتریان</span>
          </h2>
          <p className="text-base leading-relaxed text-mute">
            نقش خود را انتخاب کنید، سپس با نام کاربری و رمز وارد پنل اختصاصی شوید.
          </p>
        </div>
        <p className="relative text-xs text-mute/70">© {new Date().getFullYear()} Pouya Cloud</p>
      </aside>

      <main className="relative flex flex-1 items-center justify-center px-5 py-12">
        <div className="animate-in w-full max-w-md space-y-6">
          <div className="text-center lg:text-right">
            <p className="eyebrow mb-2">ورود کارکنان</p>
            <h1 className="font-display text-3xl font-semibold tracking-tight">
              انتخاب نقش و ورود
            </h1>
          </div>

          <form onSubmit={onSubmit} className="glass space-y-4 p-6 sm:p-8">
            {error && <p className="alert-error">{error}</p>}
            <label className="block space-y-2 text-sm">
              <span className="text-mute">نقش</span>
              <select
                className="input-field"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                required
              >
                {roles.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.labelFa}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-2 text-sm">
              <span className="text-mute">نام کاربری</span>
              <input
                className="input-field"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                dir="ltr"
                required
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
                required
              />
            </label>
            <button type="submit" disabled={busy} className="btn-primary">
              {busy ? "در حال ورود…" : "ورود به پنل"}
            </button>
          </form>

          <p className="text-center text-sm text-mute lg:text-right">
            می‌خواهید سوپرفروشنده شوید؟{" "}
            <a href="/staff/apply" className="font-medium text-warm hover:underline">
              ثبت درخواست
            </a>
          </p>
          <p className="text-center text-xs text-mute lg:text-right">
            <a href="/" className="hover:text-fg">
              ← بازگشت به فروشگاه
            </a>
          </p>
        </div>
      </main>
    </div>
  );
}
