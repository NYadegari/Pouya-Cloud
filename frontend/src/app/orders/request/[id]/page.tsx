"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useAutoRefresh } from "@/lib/useAutoRefresh";
import { AppShell } from "@/components/AppShell";
import { OrderTimeline } from "@/components/OrderTimeline";

type TimelineStep = {
  key: string;
  label: string;
  state: "done" | "current" | "upcoming" | "skipped";
};

type CustomOrder = {
  id: string;
  title: string;
  description: string;
  constraints?: Record<string, unknown>;
  status: string;
  statusLabel?: string;
  statusDescription?: string;
  timeline?: TimelineStep[];
  canPay?: boolean;
  canCancel?: boolean;
  createdAt: string;
  updatedAt: string;
};

export default function CustomOrderDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = String(params.id || "");
  const [order, setOrder] = useState<CustomOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!id) return;
      if (!opts?.silent) setLoading(true);
      try {
        const data = await api.getCustomOrder(id);
        setOrder(data.customOrder);
        if (!opts?.silent) setError(null);
      } catch (e) {
        const msg = e instanceof Error ? e.message : "سفارش پیدا نشد";
        if (msg.toLowerCase().includes("auth")) {
          router.replace(`/auth?next=/orders/request/${id}`);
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

  async function cancel() {
    if (!order || !window.confirm("لغو این سفارش؟")) return;
    setBusy(true);
    setError(null);
    try {
      const data = await api.cancelCustomOrder(order.id);
      setOrder(data.customOrder);
    } catch (e) {
      setError(e instanceof Error ? e.message : "لغو ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

  async function pay() {
    if (!order) return;
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const me = await api.me();
      if (!me.profileCompleteness?.complete) {
        setError("برای پرداخت، اول آدرس را در حساب من کامل کنید.");
        return;
      }
      const data = await api.payCustomOrder(order.id);
      setOrder(data.customOrder);
      setInfo("پرداخت ثبت شد؛ سفارش وارد مرحله ارسال شد.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "پرداخت ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

  const constraints = order?.constraints || {};
  const quantityHint =
    typeof constraints.quantityHint === "string"
      ? constraints.quantityHint
      : null;
  const budgetHint =
    typeof constraints.budgetHint === "string" ? constraints.budgetHint : null;

  return (
    <AppShell active="orders">
      <a href="/orders" className="text-sm text-mute hover:text-white">
        ← بازگشت به سفارش‌ها
      </a>

      {loading && <p className="mt-8 text-sm text-mute">در حال بارگذاری…</p>}
      {error && (
        <p className="mt-5 rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
          {error.includes("آدرس") && (
            <a href="/account" className="mt-2 block text-accent underline">
              تکمیل حساب من
            </a>
          )}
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
              سفارش #{order.id}
            </p>
            <h1 className="mt-2 font-display text-2xl font-semibold">
              {order.title}
            </h1>
            <p className="mt-2 text-sm text-warm">
              {order.statusLabel || order.status}
            </p>
            {order.statusDescription && (
              <p className="mt-1 text-sm text-mute">{order.statusDescription}</p>
            )}
            <p className="mt-2 text-xs text-mute">
              ثبت: {new Date(order.createdAt).toLocaleString("fa-IR")}
            </p>
          </div>

          <OrderTimeline timeline={order.timeline} />

          <section className="rounded-[22px] border border-line/80 bg-panel/50 p-5">
            <h2 className="text-sm font-medium text-white/90">متن سفارش</h2>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-white/85">
              {order.description}
            </p>
            {(quantityHint || budgetHint) && (
              <ul className="mt-4 space-y-1 border-t border-line/50 pt-4 text-sm text-mute">
                {quantityHint && <li>تعداد: {quantityHint}</li>}
                {budgetHint && <li>بودجه: {budgetHint}</li>}
              </ul>
            )}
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
                className="rounded-2xl border border-red-500/35 px-4 py-2.5 text-sm text-red-300 hover:bg-red-500/10 disabled:opacity-55"
              >
                {busy ? "…" : "لغو سفارش"}
              </button>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
