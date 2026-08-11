"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

type RoleOption = {
  key: string;
  labelFa: string;
  descriptionFa: string;
  shopMode?: "create" | "pick" | "none";
  pendingApproval?: boolean;
};

type ShopOption = { id: string; name: string; slug: string };

type PendingInfo = {
  message: string;
  username: string;
  roleLabel: string;
  shopName?: string | null;
  displayName?: string;
};

export default function StaffRegisterPage() {
  const router = useRouter();
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [shops, setShops] = useState<ShopOption[]>([]);
  const [role, setRole] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [shopName, setShopName] = useState("");
  const [sellerId, setSellerId] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<PendingInfo | null>(null);

  useEffect(() => {
    api
      .adminRegisterOptions()
      .then((data) => {
        const list: RoleOption[] = data.roles || [];
        setRoles(list);
        setShops(data.shops || []);
        if (list[0]) setRole(list[0].key);
      })
      .catch(() =>
        setError("بارگذاری نقش‌ها ناموفق بود. API را بررسی کنید.")
      );
  }, []);

  const selected = useMemo(
    () => roles.find((r) => r.key === role) || null,
    [roles, role]
  );

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (password !== password2) {
      setError("دو رمز عبور یکسان نیستند");
      return;
    }
    if (selected?.shopMode === "pick" && !sellerId) {
      setError("باید مشخص کنید عضو کدام فروشگاه هستید");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api.adminRegister({
        username,
        password,
        displayName: displayName.trim() || undefined,
        role,
        shopName:
          selected?.shopMode === "create" ? shopName.trim() : undefined,
        sellerId: selected?.shopMode === "pick" ? sellerId : undefined,
      });
      if (res.pendingApproval) {
        const admin = res.admin || {};
        const pickedShop = shops.find((s) => s.id === sellerId);
        setPending({
          message:
            res.message ||
            "حساب ساخته شد و پس از تأیید سوپرفروشنده فروشگاه فعال می‌شود.",
          username: admin.username || username.trim().toLowerCase(),
          roleLabel: admin.roleLabel || selected?.labelFa || role,
          shopName: admin.shopName || pickedShop?.name || null,
          displayName: admin.displayName || displayName.trim() || undefined,
        });
        return;
      }
      router.replace("/admin");
    } catch (err) {
      setError(err instanceof Error ? err.message : "ثبت‌نام ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

  if (pending) {
    return (
      <div className="relative flex min-h-screen items-center justify-center px-5 py-12">
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -left-20 top-1/4 h-72 w-72 rounded-full bg-accent/10 blur-3xl" />
          <div className="absolute -right-16 bottom-0 h-64 w-64 rounded-full bg-amber-500/10 blur-3xl" />
        </div>

        <div className="animate-in relative w-full max-w-md space-y-6">
          <div className="glass overflow-hidden rounded-[28px] p-6 sm:p-8">
            <div className="flex flex-col items-center text-center">
              <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-full border border-amber-400/30 bg-amber-400/10">
                <svg
                  className="h-8 w-8 text-amber-300"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  aria-hidden
                >
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 2" strokeLinecap="round" />
                </svg>
              </div>

              <p className="text-sm font-medium text-accent">Pouya Cloud</p>
              <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight">
                درخواست ثبت شد
              </h1>
              <p className="mt-2 text-sm leading-7 text-mute">
                حساب شما ساخته شد و در انتظار تأیید سوپرفروشنده است.
              </p>
            </div>

            <div className="mt-6 space-y-3 rounded-2xl border border-line/60 bg-white/[0.03] p-4 text-sm">
              {pending.displayName && (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-mute">نام</span>
                  <span className="font-medium">{pending.displayName}</span>
                </div>
              )}
              <div className="flex items-center justify-between gap-3">
                <span className="text-mute">نقش</span>
                <span className="font-medium">{pending.roleLabel}</span>
              </div>
              {pending.shopName && (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-mute">فروشگاه</span>
                  <span className="font-medium">{pending.shopName}</span>
                </div>
              )}
              <div className="flex items-center justify-between gap-3">
                <span className="text-mute">نام کاربری</span>
                <span className="font-mono text-xs text-white/90" dir="ltr">
                  {pending.username}
                </span>
              </div>
            </div>

            <ol className="mt-6 space-y-3 text-sm">
              <li className="flex gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-xs font-semibold text-emerald-300">
                  ✓
                </span>
                <span className="leading-6 text-mute">
                  اطلاعات ثبت شد و حساب موقتاً غیرفعال است.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-400/15 text-xs font-semibold text-amber-300">
                  ۲
                </span>
                <span className="leading-6 text-mute">
                  {pending.shopName
                    ? `سوپرفروشنده «${pending.shopName}» باید نقش شما را تأیید کند.`
                    : "سوپرفروشنده همان فروشگاه باید نقش شما را تأیید کند."}
                </span>
              </li>
              <li className="flex gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent/15 text-xs font-semibold text-accent">
                  ۳
                </span>
                <span className="leading-6 text-mute">
                  پس از تأیید، با همان نام کاربری و رمز وارد پنل شوید.
                </span>
              </li>
            </ol>

            <a
              href="/admin/login"
              className="btn-primary mt-8 flex w-full items-center justify-center"
            >
              رفتن به صفحه ورود
            </a>
          </div>

          <p className="text-center text-xs text-mute">
            <a href="/shop" className="hover:text-white">
              ← بازگشت به فروشگاه
            </a>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-5 py-12">
      <div className="animate-in w-full max-w-lg space-y-6">
        <div className="text-center">
          <p className="mb-2 text-sm font-medium text-accent">Pouya Cloud</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight">
            ثبت‌نام کارکنان و فروشندگان
          </h1>
          <p className="mt-2 text-sm text-mute">
            فروشنده و پشتیبان باید فروشگاه را انتخاب کنند تا سوپرفروشنده همان
            فروشگاه نقش‌شان را تأیید کند.
          </p>
        </div>

        <form
          onSubmit={onSubmit}
          className="glass space-y-5 rounded-[28px] p-6 sm:p-8"
        >
          {error && (
            <p className="rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-sm text-red-300">
              {error}
            </p>
          )}

          <fieldset className="space-y-2">
            <legend className="text-sm text-mute">نقش</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {roles.map((r) => (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => {
                    setRole(r.key);
                    setSellerId("");
                  }}
                  className={`rounded-2xl border px-3 py-3 text-right transition ${
                    role === r.key
                      ? "border-accent bg-accent/10"
                      : "border-line/70 hover:border-white/20"
                  }`}
                >
                  <p className="text-sm font-semibold">{r.labelFa}</p>
                  <p className="mt-1 text-xs leading-5 text-mute">
                    {r.descriptionFa}
                  </p>
                </button>
              ))}
            </div>
          </fieldset>

          <label className="block space-y-2 text-sm">
            <span className="text-mute">نام نمایشی</span>
            <input
              className="input-field"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="مثلاً سارا محمدی"
            />
          </label>

          {selected?.shopMode === "create" && (
            <label className="block space-y-2 text-sm">
              <span className="text-mute">نام فروشگاه جدید</span>
              <input
                className="input-field"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder="فروشگاه من"
                required
              />
            </label>
          )}

          {selected?.shopMode === "pick" && (
            <label className="block space-y-2 text-sm">
              <span className="text-mute">فروشگاه</span>
              <select
                className="input-field"
                value={sellerId}
                onChange={(e) => setSellerId(e.target.value)}
                required
              >
                <option value="">انتخاب کنید کدام فروشگاه…</option>
                {shops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              {shops.length === 0 && (
                <span className="text-xs text-mute">
                  هنوز فروشگاهی ثبت نشده. اول یک سوپرفروشنده فروشگاه بسازد.
                </span>
              )}
            </label>
          )}

          <label className="block space-y-2 text-sm">
            <span className="text-mute">نام کاربری</span>
            <input
              className="input-field"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              dir="ltr"
              placeholder="sara_shop"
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
              autoComplete="new-password"
              dir="ltr"
              minLength={8}
              required
            />
          </label>

          <label className="block space-y-2 text-sm">
            <span className="text-mute">تکرار رمز عبور</span>
            <input
              type="password"
              className="input-field"
              value={password2}
              onChange={(e) => setPassword2(e.target.value)}
              autoComplete="new-password"
              dir="ltr"
              minLength={8}
              required
            />
          </label>

          <button type="submit" disabled={busy || !role} className="btn-primary">
            {busy
              ? "در حال ثبت…"
              : selected?.pendingApproval
                ? "ارسال درخواست تأیید"
                : "ساخت حساب و ورود"}
          </button>
        </form>

        <p className="text-center text-xs text-mute">
          قبلاً حساب دارید؟{" "}
          <a href="/admin/login" className="text-accent hover:underline">
            ورود
          </a>
          <span className="mx-2">·</span>
          <a href="/shop" className="hover:text-white">
            فروشگاه
          </a>
        </p>
      </div>
    </div>
  );
}
