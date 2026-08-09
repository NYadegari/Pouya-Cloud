"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { ShopHeader } from "@/components/ShopHeader";

type OrderItem = {
  productId?: string;
  slug?: string;
  title?: string;
  unitPrice?: number;
  quantity?: number;
  lineTotal?: number;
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

export default function OrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const me = await api.me();
        if (!me.authenticated) {
          router.replace("/auth?next=/orders");
          return;
        }
        const data = await api.listOrders();
        setOrders(data.orders || []);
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
  }, [router]);

  return (
    <div className="min-h-screen">
      <ShopHeader active="orders" />
      <main className="mx-auto max-w-3xl px-5 py-8 sm:py-10">
        <h1 className="font-display text-3xl font-semibold tracking-tight">
          سفارش‌های من
        </h1>
        <p className="mt-2 text-sm text-mute">
          وضعیت و تاریخچهٔ سفارش‌های ثبت‌شده
        </p>

        {error && (
          <p className="mt-5 rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </p>
        )}

        {loading ? (
          <p className="mt-8 text-sm text-mute">در حال بارگذاری…</p>
        ) : orders.length === 0 ? (
          <div className="glass mt-8 rounded-[28px] px-6 py-12 text-center">
            <p className="text-mute">هنوز سفارشی ثبت نکرده‌اید.</p>
            <a
              href="/shop"
              className="mt-5 inline-flex rounded-2xl bg-accent px-5 py-2.5 text-sm font-semibold text-ink"
            >
              رفتن به فروشگاه
            </a>
          </div>
        ) : (
          <div className="mt-8 space-y-4">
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
                  {(o.items || []).map((i) => i.title).filter(Boolean).join("، ")}
                </p>
              </a>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
