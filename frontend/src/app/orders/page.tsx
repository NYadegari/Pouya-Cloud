"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { cart, type CartItem } from "@/lib/cart";
import { formatPrice } from "@/lib/format";
import { ShopHeader } from "@/components/ShopHeader";

type OrderItem = {
  productId?: string;
  slug?: string;
  title?: string;
  unitPrice?: number;
  quantity?: number;
  lineTotal?: number;
  colorName?: string | null;
};

type TimelineStep = {
  key: string;
  label: string;
  state: "done" | "current" | "upcoming" | "skipped";
};

type Order = {
  id: string;
  status: string;
  statusLabel?: string;
  statusDescription?: string;
  timeline?: TimelineStep[];
  total: number;
  currency: string;
  items: OrderItem[];
  createdAt: string;
};

const MISSING_FA: Record<string, string> = {
  firstName: "نام",
  lastName: "نام خانوادگی",
  address: "آدرس",
  postalCode: "کد پستی",
  phone: "موبایل",
  authentication: "ورود به حساب",
};

export default function OrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>([]);
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [profileOk, setProfileOk] = useState(true);
  const [missingLabels, setMissingLabels] = useState<string[]>([]);

  function syncCart() {
    setCartItems(cart.getAll());
  }

  async function loadOrders() {
    const data = await api.listOrders();
    setOrders(data.orders || []);
  }

  useEffect(() => {
    syncCart();
    window.addEventListener("pc-cart-changed", syncCart);
    (async () => {
      try {
        const me = await api.me();
        if (!me.authenticated) {
          router.replace("/auth?next=/orders");
          return;
        }
        const completeness = me.profileCompleteness;
        setProfileOk(Boolean(completeness?.complete));
        setMissingLabels(
          (completeness?.missing || []).map((k: string) => MISSING_FA[k] || k)
        );
        await loadOrders();
      } catch (e) {
        const msg = e instanceof Error ? e.message : "بارگذاری سفارش‌ها ناموفق";
        if (msg.toLowerCase().includes("auth")) {
          router.replace("/auth?next=/orders");
          return;
        }
        setError(msg);
      } finally {
        setLoading(false);
      }
    })();
    return () => window.removeEventListener("pc-cart-changed", syncCart);
  }, [router]);

  const ownedItems = cartItems.filter((i) => i.source === "owned" && i.inStock);
  const cartTotal = ownedItems.reduce((n, i) => n + i.price * i.quantity, 0);

  async function placeOrder() {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const me = await api.me();
      if (!me.authenticated) {
        router.push("/auth?next=/orders");
        return;
      }
      if (me.profileCompleteness && !me.profileCompleteness.complete) {
        setProfileOk(false);
        setMissingLabels(
          (me.profileCompleteness.missing || []).map(
            (k: string) => MISSING_FA[k] || k
          )
        );
        setError(
          "برای ثبت سفارش، اول اطلاعات حساب را در «حساب من» کامل کنید."
        );
        return;
      }
      if (ownedItems.length === 0) {
        setError(
          "سبد قابل سفارش خالی است. از فروشگاه کالای خودیِ موجود اضافه کنید."
        );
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
      syncCart();
      await api.track("order_placed", {
        orderId: res.order?.id,
        productIds: ownedItems.map((i) => i.productId),
        category: ownedItems[0]?.category || null,
        brand: ownedItems[0]?.brand || null,
      });
      setInfo("سفارش ثبت شد و برای تأیید ادمین ارسال شد.");
      await loadOrders();
      if (res.order?.id) {
        router.push(`/orders/${res.order.id}`);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "ثبت سفارش ناموفق بود";
      if (msg.toLowerCase().includes("authentication")) {
        router.push("/auth?next=/orders");
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen">
      <ShopHeader active="orders" />
      <main className="mx-auto max-w-3xl px-5 py-8 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-tight">
              سفارش‌ها
            </h1>
            <p className="mt-2 text-sm text-mute">
              ثبت سفارش جدید از سبد، و پیگیری وضعیت سفارش‌های قبلی
            </p>
          </div>
          <a href="/shop" className="btn-ghost">
            رفتن به فروشگاه
          </a>
        </div>

        {error && (
          <div className="mt-5 rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
            {error.includes("حساب") && (
              <a
                href="/account"
                className="mt-2 block text-accent hover:underline"
              >
                تکمیل حساب من
              </a>
            )}
          </div>
        )}
        {info && (
          <p className="mt-5 rounded-2xl border border-accent/25 bg-accent/5 px-4 py-3 text-sm text-accent">
            {info}
          </p>
        )}

        {!profileOk && (
          <div className="mt-5 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-sm text-amber-100/90">
            برای ثبت سفارش این موارد لازم است
            {missingLabels.length ? `: ${missingLabels.join("، ")}` : "."}
            <a
              href="/account"
              className="mt-2 block font-medium text-accent hover:underline"
            >
              تکمیل حساب من
            </a>
          </div>
        )}

        {/* New order from cart */}
        <section className="mt-8 space-y-3">
          <h2 className="font-display text-lg font-semibold">ثبت سفارش جدید</h2>
          {ownedItems.length === 0 ? (
            <div className="rounded-[22px] border border-dashed border-line/70 bg-panel/20 px-5 py-8 text-center">
              <p className="text-sm text-mute">
                سبد خرید خالی است. کالا را از فروشگاه اضافه کنید، بعد اینجا یا از
                صفحهٔ سبد ثبت سفارش کنید.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <a
                  href="/shop"
                  className="rounded-2xl bg-accent px-5 py-2.5 text-sm font-semibold text-ink"
                >
                  انتخاب کالا
                </a>
                <a href="/cart" className="btn-ghost">
                  مشاهده سبد
                </a>
              </div>
            </div>
          ) : (
            <div className="space-y-3 rounded-[22px] border border-line/80 bg-panel/50 p-5">
              <ul className="space-y-3">
                {ownedItems.map((item) => (
                  <li
                    key={`${item.productId}::${item.variantId || ""}`}
                    className="flex flex-wrap items-center justify-between gap-2 text-sm"
                  >
                    <div>
                      <p className="font-medium text-white/90">{item.title}</p>
                      {item.colorName && (
                        <p className="text-xs text-mute">رنگ: {item.colorName}</p>
                      )}
                      <p className="text-xs text-mute">
                        تعداد: {item.quantity.toLocaleString("fa-IR")}
                      </p>
                    </div>
                    <p dir="ltr" className="font-medium">
                      {formatPrice(item.price * item.quantity, item.currency)}
                    </p>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line/50 pt-4">
                <div>
                  <p className="text-xs text-mute">جمع قابل سفارش</p>
                  <p className="text-lg font-semibold" dir="ltr">
                    {formatPrice(cartTotal)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a href="/cart" className="btn-ghost">
                    ویرایش سبد
                  </a>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={placeOrder}
                    className="rounded-2xl bg-accent px-5 py-2.5 text-sm font-semibold text-ink disabled:opacity-55"
                  >
                    {busy ? "در حال ثبت…" : "ثبت سفارش"}
                  </button>
                </div>
              </div>
              <p className="text-xs text-mute">
                بعد از ثبت، سفارش با وضعیت «در انتظار تأیید» به پنل ادمین می‌رود.
              </p>
            </div>
          )}
        </section>

        {/* History */}
        <section className="mt-10">
          <h2 className="font-display text-lg font-semibold">سفارش‌های قبلی</h2>
          {loading ? (
            <p className="mt-4 text-sm text-mute">در حال بارگذاری…</p>
          ) : orders.length === 0 ? (
            <p className="mt-4 text-sm text-mute">هنوز سفارشی ثبت نکرده‌اید.</p>
          ) : (
            <div className="mt-4 space-y-4">
              {orders.map((o) => (
                <a
                  key={o.id}
                  href={`/orders/${o.id}`}
                  className="block rounded-[22px] border border-line/80 bg-panel/50 p-5 transition hover:border-accent/35"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-mute" dir="ltr">
                        #{o.id.slice(0, 10)}…
                      </p>
                      <p className="mt-1 text-sm font-medium">
                        {o.statusLabel || o.status}
                      </p>
                      <p className="mt-1 text-xs text-mute">
                        {new Date(o.createdAt).toLocaleString("fa-IR")}
                      </p>
                    </div>
                    <p className="text-sm font-semibold" dir="ltr">
                      {formatPrice(o.total, o.currency)}
                    </p>
                  </div>
                  <p className="mt-3 line-clamp-1 text-xs text-mute">
                    {(o.items || [])
                      .map((i) => i.title)
                      .filter(Boolean)
                      .join("، ")}
                  </p>
                </a>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
