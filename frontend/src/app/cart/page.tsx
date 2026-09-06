"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { cart, type CartItem } from "@/lib/cart";
import { formatPrice } from "@/lib/format";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";

const MISSING_FA: Record<string, string> = {
  firstName: "نام",
  lastName: "نام خانوادگی",
  address: "آدرس",
  postalCode: "کد پستی",
  phone: "موبایل",
  authentication: "ورود به حساب",
};

export default function CartPage() {
  const router = useRouter();
  const [items, setItems] = useState<CartItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [needAddress, setNeedAddress] = useState(false);
  const [missingLabels, setMissingLabels] = useState<string[]>([]);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [address, setAddress] = useState("");

  function sync() {
    setItems(cart.getAll());
  }

  useEffect(() => {
    sync();
    api.track("cart_viewed", { path: "/cart" }).catch(() => {});
    window.addEventListener("pc-cart-changed", sync);
    return () => window.removeEventListener("pc-cart-changed", sync);
  }, []);

  const ownedItems = items.filter((i) => i.source === "owned" && i.inStock);
  const total = ownedItems.reduce((n, i) => n + i.price * i.quantity, 0);

  async function loadProfileForm() {
    const me = await api.me();
    if (!me.authenticated) return me;
    setFirstName(me.user?.firstName || "");
    setLastName(me.user?.lastName || "");
    setPhone(me.user?.phone || "");
    setPostalCode(me.user?.postalCode || "");
    setAddress(me.user?.address || "");
    const complete = Boolean(me.profileCompleteness?.complete);
    setNeedAddress(!complete);
    setMissingLabels(
      (me.profileCompleteness?.missing || []).map(
        (k: string) => MISSING_FA[k] || k
      )
    );
    return me;
  }

  async function saveAddress(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.updateProfile({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
        postalCode: postalCode.trim(),
        address: address.trim(),
      });
      const me = await loadProfileForm();
      if (me.profileCompleteness?.complete) {
        setInfo("آدرس ذخیره شد. می‌توانید پرداخت را ادامه دهید.");
        setNeedAddress(false);
      } else {
        setError(
          `هنوز ناقص است: ${(me.profileCompleteness?.missing || [])
            .map((k: string) => MISSING_FA[k] || k)
            .join("، ")}`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "ذخیره آدرس ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

  async function checkout() {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      let me = await api.me();
      if (!me.authenticated) {
        router.push("/auth?next=/cart");
        return;
      }
      me = await loadProfileForm();
      if (!me.profileCompleteness?.complete) {
        setNeedAddress(true);
        setError(
          "قبل از ثبت سفارش، آدرس و اطلاعات حساب را کامل کنید."
        );
        return;
      }
      if (ownedItems.length === 0) {
        setError("سبد قابل خرید خالی است (فقط کالای خودیِ موجود).");
        return;
      }

      const res = await api.createOrder({
        items: ownedItems.map((i) => ({
          productId: i.productId,
          quantity: i.quantity,
          variantId: i.variantId || null,
          colorName: i.colorName || null,
          unitPrice: i.price,
        })),
      });
      cart.clear();
      sync();
      await api.track("order_placed", {
        orderId: res.order?.id,
        productIds: ownedItems.map((i) => i.productId),
      });
      router.push(`/checkout/${res.order?.id}`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "ثبت سفارش ناموفق بود";
      if (msg.toLowerCase().includes("authentication") || msg.includes("ورود")) {
        router.push("/auth?next=/cart");
      } else if (msg.includes("آدرس") || msg.includes("حساب")) {
        setNeedAddress(true);
        setError(msg);
        await loadProfileForm().catch(() => {});
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell active="cart">
      <PageHeader
        title="سبد خرید"
        description="خرید از کاتالوگ با پرداخت. برای سفارش عمده یا کالای ناموجود از «سفارش‌ها» استفاده کنید."
        actions={
          <a href="/orders" className="btn-ghost">
            سفارش متنی
          </a>
        }
      />

      {error && (
        <div className="mt-5 rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}
      {info && (
        <div className="mt-5 rounded-2xl border border-accent/25 bg-accent/5 px-4 py-3 text-sm text-accent">
          {info}
        </div>
      )}

      {needAddress && (
        <form
          onSubmit={saveAddress}
          className="mt-5 space-y-3 rounded-[22px] border border-amber-500/35 bg-amber-500/10 p-5"
        >
          <h2 className="font-display text-base font-semibold text-amber-100">
            آدرس برای پرداخت
          </h2>
          <p className="text-xs text-amber-100/80">
            قبل از پرداخت این موارد لازم است
            {missingLabels.length ? `: ${missingLabels.join("، ")}` : "."}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              className="input-field"
              placeholder="نام"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              required
            />
            <input
              className="input-field"
              placeholder="نام خانوادگی"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              required
            />
            <input
              className="input-field"
              placeholder="موبایل ۰۹xxxxxxxxx"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
              dir="ltr"
            />
            <input
              className="input-field"
              placeholder="کد پستی ۱۰ رقمی"
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
              required
              dir="ltr"
            />
          </div>
          <textarea
            className="input-field min-h-[88px]"
            placeholder="آدرس کامل تحویل"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            required
          />
          <button type="submit" disabled={busy} className="btn-primary">
            {busy ? "…" : "ذخیره آدرس و ادامه"}
          </button>
        </form>
      )}

      {items.length === 0 ? (
        <div className="glass mt-4 px-6 py-12 text-center">
          <p className="text-mute">سبد خالی است.</p>
          <a
            href="/shop"
            className="mt-5 inline-flex rounded-2xl bg-accent px-5 py-2.5 text-sm font-semibold text-white"
          >
            رفتن به فروشگاه
          </a>
        </div>
      ) : (
        <div className="mt-8 space-y-4">
          {items.map((item) => (
            <div
              key={`${item.productId}::${item.variantId || ""}`}
              className="glass flex flex-col gap-4 rounded-[22px] p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <a
                  href={`/product/${item.slug}`}
                  className="font-medium hover:text-accent"
                >
                  {item.title}
                </a>
                {item.colorName && (
                  <p className="mt-1 text-xs text-mute">رنگ: {item.colorName}</p>
                )}
                <p className="mt-1 text-sm text-mute" dir="ltr">
                  {formatPrice(item.price, item.currency)}
                </p>
                <p className="mt-1 text-xs text-mute">
                  {item.source === "owned" ? "خودی" : "بیرونی"}
                  {!item.inStock ? " · ناموجود" : ""}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center rounded-xl border border-line">
                  <button
                    type="button"
                    className="px-3 py-2 text-mute hover:text-white"
                    onClick={() =>
                      cart.setQty(
                        item.productId,
                        item.quantity - 1,
                        item.variantId
                      )
                    }
                  >
                    −
                  </button>
                  <span className="min-w-8 text-center text-sm" dir="ltr">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    className="px-3 py-2 text-mute hover:text-white"
                    onClick={() =>
                      cart.setQty(
                        item.productId,
                        item.quantity + 1,
                        item.variantId
                      )
                    }
                  >
                    +
                  </button>
                </div>
                <button
                  type="button"
                  className="text-xs text-red-300 hover:underline"
                  onClick={() => cart.remove(item.productId, item.variantId)}
                >
                  حذف
                </button>
              </div>
            </div>
          ))}

          <div className="relative overflow-hidden rounded-[24px] border border-accent/25 bg-gradient-to-l from-accent/15 via-panel/80 to-panel/40 p-5 sm:p-6">
            <div
              className="pointer-events-none absolute -left-10 top-1/2 h-32 w-32 -translate-y-1/2 rounded-full bg-accent/20 blur-3xl"
              aria-hidden
            />
            <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1 text-right sm:text-right">
                <p className="text-xs font-medium tracking-wide text-mute">
                  جمع قابل پرداخت
                  {ownedItems.length > 0 && (
                    <span className="mr-2 text-white/45">
                      · {ownedItems.length.toLocaleString("fa-IR")} قلم
                    </span>
                  )}
                </p>
                <p
                  className="font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl"
                  dir="ltr"
                >
                  {formatPrice(total)}
                </p>
                {ownedItems.length < items.length && (
                  <p className="pt-1 text-xs leading-relaxed text-amber-200/80">
                    موارد بیرونی یا ناموجود در این مبلغ نیستند.
                  </p>
                )}
              </div>

              <button
                type="button"
                disabled={busy || ownedItems.length === 0}
                onClick={checkout}
                className="group inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-accent px-7 py-3.5 text-sm font-semibold text-white shadow-glow-accent transition hover:bg-accent-dim disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
              >
                {busy ? (
                  "در حال ثبت…"
                ) : (
                  <>
                    <span>ادامه و پرداخت</span>
                    <span
                      aria-hidden
                      className="text-base leading-none transition group-hover:-translate-x-0.5"
                    >
                      ←
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
