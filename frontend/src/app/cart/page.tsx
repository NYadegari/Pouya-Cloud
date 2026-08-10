"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { cart, type CartItem } from "@/lib/cart";
import { formatPrice } from "@/lib/format";
import { ShopHeader } from "@/components/ShopHeader";

export default function CartPage() {
  const router = useRouter();
  const [items, setItems] = useState<CartItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function sync() {
    setItems(cart.getAll());
  }

  useEffect(() => {
    sync();
    api.track("cart_viewed", { path: "/cart" }).catch(() => {});
    window.addEventListener("pc-cart-changed", sync);
    return () => window.removeEventListener("pc-cart-changed", sync);
  }, []);

  const total = items.reduce((n, i) => n + i.price * i.quantity, 0);
  const ownedItems = items.filter((i) => i.source === "owned" && i.inStock);

  async function checkout() {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const me = await api.me();
      if (!me.authenticated) {
        setError("برای ثبت سفارش باید وارد حساب شوید.");
        router.push("/auth?next=/cart");
        return;
      }
      if (me.profileCompleteness && !me.profileCompleteness.complete) {
        setError(
          "اطلاعات حساب ناقص است. اول پروفایل را در «حساب من» کامل کنید."
        );
        return;
      }
      if (ownedItems.length === 0) {
        setError("سبد قابل سفارش خالی است (فقط کالای خودیِ موجود).");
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
      await api.track("order_placed", {
        orderId: res.order?.id,
        productIds: ownedItems.map((i) => i.productId),
        category: ownedItems[0]?.category || null,
        brand: ownedItems[0]?.brand || null,
      });
      router.push(`/orders/${res.order?.id}`);
      return;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "ثبت سفارش ناموفق بود";
      if (msg.toLowerCase().includes("authentication")) {
        setError("برای ثبت سفارش باید وارد حساب شوید.");
        router.push("/auth?next=/cart");
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen">
      <ShopHeader active="cart" />
      <main className="mx-auto max-w-3xl px-5 py-8 sm:py-10">
        <h1 className="animate-in font-display text-3xl font-semibold tracking-tight">
          سبد خرید
        </h1>
        <p className="mt-2 text-sm text-mute">
          سفارش فقط برای کالاهای خودیِ موجود ثبت می‌شود. می‌توانید از صفحهٔ{" "}
          <a href="/orders" className="text-accent hover:underline">
            سفارش‌ها
          </a>{" "}
          هم ثبت کنید.
        </p>

        {error && (
          <div className="mt-5 rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
            {error.includes("پروفایل") && (
              <a href="/account" className="mt-2 block text-accent hover:underline">
                رفتن به حساب من
              </a>
            )}
          </div>
        )}
        {info && (
          <div className="mt-5 rounded-2xl border border-accent/25 bg-accent/5 px-4 py-3 text-sm text-accent">
            {info}
          </div>
        )}

        {items.length === 0 ? (
          <div className="glass mt-8 rounded-[28px] px-6 py-12 text-center">
            <p className="text-mute">سبد خالی است.</p>
            <a
              href="/shop"
              className="mt-5 inline-flex rounded-2xl bg-accent px-5 py-2.5 text-sm font-semibold text-ink"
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
                    <p className="mt-1 flex items-center gap-2 text-xs text-mute">
                      {item.colorHex && (
                        <span
                          className="inline-block h-3 w-3 rounded-full border border-white/20"
                          style={{ backgroundColor: item.colorHex }}
                        />
                      )}
                      رنگ: {item.colorName}
                    </p>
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
                    onClick={() =>
                      cart.remove(item.productId, item.variantId)
                    }
                  >
                    حذف
                  </button>
                </div>
              </div>
            ))}

            <div className="glass rounded-[22px] p-5">
              <div className="flex items-center justify-between text-sm">
                <span className="text-mute">جمع سبد</span>
                <span className="text-lg font-semibold" dir="ltr">
                  {formatPrice(total)}
                </span>
              </div>
              {ownedItems.length < items.length && (
                <p className="mt-2 text-xs text-mute">
                  موارد بیرونی/ناموجود در سفارش نهایی لحاظ نمی‌شوند.
                </p>
              )}
              <button
                disabled={busy || ownedItems.length === 0}
                onClick={checkout}
                className="btn-primary mt-5"
              >
                {busy ? "در حال ثبت…" : "ثبت سفارش"}
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
