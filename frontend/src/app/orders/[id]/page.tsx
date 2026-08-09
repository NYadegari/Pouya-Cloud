"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { ShopHeader } from "@/components/ShopHeader";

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
  }>;
  note?: string | null;
  createdAt: string;
  updatedAt: string;
};

export default function OrderDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = String(params.id || "");
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const data = await api.getOrder(id);
      setOrder(data.order);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "سفارش پیدا نشد";
      if (msg.toLowerCase().includes("auth")) {
        router.replace(`/auth?next=/orders/${id}`);
        return;
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (id) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function cancel() {
    if (!order || !window.confirm("لغو این سفارش؟")) return;
    setBusy(true);
    setError(null);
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
    <div className="min-h-screen">
      <ShopHeader active="orders" />
      <main className="mx-auto max-w-3xl px-5 py-8 sm:py-10">
        <a href="/orders" className="text-sm text-mute hover:text-white">
          ← بازگشت به سفارش‌ها
        </a>

        {loading && (
          <p className="mt-8 text-sm text-mute">در حال بارگذاری…</p>
        )}
        {error && (
          <p className="mt-5 rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </p>
        )}

        {!loading && order && (
          <div className="animate-in mt-6 space-y-6">
            <div>
              <p className="text-xs text-mute" dir="ltr">
                سفارش #{order.id}
              </p>
              <h1 className="mt-2 font-display text-3xl font-semibold">
                {order.statusLabel || order.status}
              </h1>
              <p className="mt-2 text-sm text-mute">
                {order.statusDescription}
              </p>
              <p className="mt-2 text-xs text-mute">
                ثبت: {new Date(order.createdAt).toLocaleString("fa-IR")}
              </p>
            </div>

            <div className="glass rounded-[24px] p-5">
              <p className="mb-4 text-sm font-medium">مراحل پیگیری</p>
              <ol className="space-y-3">
                {(order.timeline || []).map((step) => (
                  <li key={step.key} className="flex items-center gap-3 text-sm">
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold ${
                        step.state === "done"
                          ? "bg-accent text-ink"
                          : step.state === "current"
                            ? "border-2 border-accent text-accent"
                            : step.state === "skipped"
                              ? "bg-white/5 text-mute/50"
                              : "bg-white/5 text-mute"
                      }`}
                    >
                      {step.state === "done" ? "✓" : "•"}
                    </span>
                    <span
                      className={
                        step.state === "current"
                          ? "font-semibold text-white"
                          : "text-mute"
                      }
                    >
                      {step.label}
                    </span>
                  </li>
                ))}
              </ol>
              {order.status === "cancelled" && (
                <p className="mt-4 text-sm text-red-300">این سفارش لغو شده است.</p>
              )}
            </div>

            <div className="space-y-3">
              <p className="text-sm font-medium">اقلام</p>
              {order.items.map((item, idx) => (
                <div
                  key={`${item.slug}-${idx}`}
                  className="flex items-center justify-between rounded-2xl border border-line/70 px-4 py-3 text-sm"
                >
                  <div>
                    {item.slug ? (
                      <a
                        href={`/product/${item.slug}`}
                        className="font-medium hover:text-accent"
                      >
                        {item.title}
                      </a>
                    ) : (
                      <span>{item.title}</span>
                    )}
                    <p className="text-xs text-mute">
                      تعداد {item.quantity?.toLocaleString("fa-IR")}
                    </p>
                  </div>
                  <span dir="ltr">
                    {formatPrice(item.lineTotal || 0, order.currency)}
                  </span>
                </div>
              ))}
              <div className="flex justify-between border-t border-line/60 pt-3 text-sm font-semibold">
                <span>جمع</span>
                <span dir="ltr">
                  {formatPrice(order.total, order.currency)}
                </span>
              </div>
            </div>

            {order.status === "pending" && (
              <button
                type="button"
                disabled={busy}
                onClick={cancel}
                className="rounded-2xl border border-red-500/30 px-4 py-2.5 text-sm text-red-300 hover:bg-red-500/10"
              >
                لغو سفارش
              </button>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
