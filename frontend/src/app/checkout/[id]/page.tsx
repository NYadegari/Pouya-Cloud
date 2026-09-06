"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { useAutoRefresh } from "@/lib/useAutoRefresh";
import { AppShell } from "@/components/AppShell";
import { OrderTimeline } from "@/components/OrderTimeline";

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
  items: Array<{
    title?: string;
    quantity?: number;
    unitPrice?: number;
    lineTotal?: number;
    slug?: string;
    colorName?: string | null;
  }>;
  canPay?: boolean;
  canCancel?: boolean;
  createdAt: string;
};

export default function CheckoutPage() {
  const params = useParams();
  const router = useRouter();
  const id = String(params.id || "");
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!id) return;
      if (!opts?.silent) setLoading(true);
      try {
        const data = await api.getOrder(id);
        setOrder(data.order);
        if (!opts?.silent) setError(null);
      } catch (e) {
        const msg = e instanceof Error ? e.message : "سفارش پیدا نشد";
        if (msg.toLowerCase().includes("auth")) {
          router.replace(`/auth?next=/checkout/${id}`);
          return;
        }
        if (!opts?.silent) setError(msg);
      } finally {
        if (!opts?.silent) setLoading(false);
      }
    },
    [id, router]
  );

  useEffect(() => {
    if (id) void load();
  }, [id, load]);

  useAutoRefresh(() => load({ silent: true }), {
    enabled: Boolean(id),
    intervalMs: 4000,
  });

  async function pay() {
    if (!order) return;
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const me = await api.me();
      if (!me.profileCompleteness?.complete) {
        setError("آدرس حساب ناقص است. اول در سبد یا حساب من تکمیل کنید.");
        return;
      }
      const data = await api.payOrder(order.id);
      setOrder(data.order);
      setInfo("پرداخت ثبت شد؛ سفارش وارد مرحله ارسال شد.");
      await api.track("order_paid", { orderId: order.id }).catch(() => {});
    } catch (e) {
      setError(e instanceof Error ? e.message : "پرداخت ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (!order || !window.confirm("لغو این سفارش؟")) return;
    setBusy(true);
    try {
      const data = await api.cancelOrder(order.id);
      setOrder(data.order);
    } catch (e) {
      setError(e instanceof Error ? e.message : "لغو ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell active="cart">
      <a href="/orders" className="text-sm text-mute hover:text-white">
        ← بازگشت به سفارش‌ها
      </a>

      {loading && <p className="mt-8 text-sm text-mute">در حال بارگذاری…</p>}
      {error && (
        <p className="mt-5 rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      )}
      {info && (
        <p className="mt-5 rounded-2xl border border-accent/25 bg-accent/5 px-4 py-3 text-sm text-accent">
          {info}
        </p>
      )}

      {!loading && order && (
        <div className="animate-in mt-6 space-y-6">
          <div>
            <p className="text-xs text-mute" dir="ltr">
              خرید #{order.id}
            </p>
            <h1 className="mt-2 font-display text-2xl font-semibold">
              {order.statusLabel || order.status}
            </h1>
            <p className="mt-2 text-sm text-mute">{order.statusDescription}</p>
          </div>

          <OrderTimeline timeline={order.timeline} />

          <section className="rounded-[22px] border border-line/80 bg-panel/50 p-5">
            <ul className="space-y-3">
              {(order.items || []).map((item, idx) => (
                <li
                  key={`${item.slug}-${idx}`}
                  className="flex justify-between gap-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-white/90">{item.title}</p>
                    {item.colorName && (
                      <p className="text-xs text-mute">رنگ: {item.colorName}</p>
                    )}
                    <p className="text-xs text-mute">
                      تعداد: {(item.quantity || 1).toLocaleString("fa-IR")}
                    </p>
                  </div>
                  <p dir="ltr" className="font-medium">
                    {formatPrice(item.lineTotal || 0, order.currency)}
                  </p>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex justify-between border-t border-line/50 pt-4 text-sm">
              <span className="text-mute">مبلغ کل</span>
              <span className="text-lg font-semibold" dir="ltr">
                {formatPrice(order.total, order.currency)}
              </span>
            </div>
          </section>

          <div className="flex flex-wrap gap-3">
            {order.canPay && (
              <button
                type="button"
                disabled={busy}
                onClick={pay}
                className="rounded-2xl bg-accent px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-55"
              >
                {busy ? "…" : "پرداخت"}
              </button>
            )}
            {order.canCancel && (
              <button
                type="button"
                disabled={busy}
                onClick={cancel}
                className="rounded-2xl border border-red-500/35 px-4 py-2.5 text-sm text-red-300 disabled:opacity-55"
              >
                لغو
              </button>
            )}
            <a href="/shop" className="btn-ghost">
              ادامه خرید
            </a>
          </div>
        </div>
      )}
    </AppShell>
  );
}
