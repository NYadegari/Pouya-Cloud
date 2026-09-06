"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useAutoRefresh } from "@/lib/useAutoRefresh";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";

type CustomOrder = {
  id: string;
  title: string;
  description: string;
  constraints?: Record<string, unknown>;
  status: string;
  statusLabel?: string;
  statusDescription?: string;
  canPay?: boolean;
  createdAt: string;
};

const PLACEHOLDER = `مثلاً:
- ۲۰ عدد لپ‌تاپ دانشجویی با رم ۱۶ گیگ، ترجیحاً ایسوس یا لنوو
- بودجه‌ی تقریبی هر دستگاه زیر ۴۵ میلیون
- تحویل تهران، تا دو هفته آینده
- اگر موجودی کاتالوگ ندارید، پیشنهاد جایگزین بدهید`;

export default function OrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<CustomOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [quantityHint, setQuantityHint] = useState("");
  const [budgetHint, setBudgetHint] = useState("");

  const [ready, setReady] = useState(false);

  const loadOrders = useCallback(async () => {
    const data = await api.listCustomOrders();
    setOrders(data.customOrders || []);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const me = await api.me();
        if (!me.authenticated) {
          router.replace("/auth?next=/orders");
          return;
        }
        await loadOrders();
        setReady(true);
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
  }, [router, loadOrders]);

  useAutoRefresh(() => loadOrders(), {
    enabled: ready,
    intervalMs: 5000,
  });

  async function submitOrder(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const me = await api.me();
      if (!me.authenticated) {
        router.push("/auth?next=/orders");
        return;
      }

      const text = description.trim();
      if (text.length < 10) {
        setError(
          "متن سفارش را کامل‌تر بنویسید (حداقل چند کلمه دربارهٔ کالا و تعداد)."
        );
        return;
      }

      const constraints: Record<string, string> = {};
      if (quantityHint.trim()) constraints.quantityHint = quantityHint.trim();
      if (budgetHint.trim()) constraints.budgetHint = budgetHint.trim();

      const res = await api.createCustomOrder({
        title: title.trim() || undefined,
        description: text,
        constraints:
          Object.keys(constraints).length > 0 ? constraints : undefined,
      });

      await api.track("custom_order_placed", {
        customOrderId: res.customOrder?.id,
      });

      setTitle("");
      setDescription("");
      setQuantityHint("");
      setBudgetHint("");
      setInfo(
        "سفارش متنی ثبت شد. فعلاً پرداختی لازم نیست؛ بعد از تأیید ادمین مرحلهٔ پرداخت باز می‌شود."
      );
      await loadOrders();
      if (res.customOrder?.id) {
        router.push(`/orders/request/${res.customOrder.id}`);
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
    <AppShell active="orders">
      <PageHeader
        title="سفارش‌ها"
        description="سفارش متنی برای کالای ناموجود یا عمده — بدون پرداخت تا تأیید ادمین. خرید کاتالوگ از سبد است."
        actions={
          <a href="/cart" className="btn-ghost">
            سبد خرید
          </a>
        }
      />

      {error && (
        <div className="mt-5 rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}
      {info && (
        <p className="mt-5 rounded-2xl border border-accent/25 bg-accent/5 px-4 py-3 text-sm text-accent">
          {info}
        </p>
      )}

      <section className="mt-8">
        <h2 className="font-display text-lg font-semibold">ثبت سفارش متنی</h2>
        <p className="mt-1 text-sm text-mute">
          مدل، تعداد، بودجه و توضیحات را بنویسید. پرداخت فقط بعد از تأیید در پنل
          ادمین فعال می‌شود.
        </p>

        <form
          onSubmit={submitOrder}
          className="mt-4 space-y-4 rounded-[22px] border border-line/80 bg-panel/50 p-5"
        >
          <label className="block space-y-1.5">
            <span className="text-xs text-mute">عنوان کوتاه (اختیاری)</span>
            <input
              className="input-field"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثلاً: لپ‌تاپ عمده برای آموزشگاه"
              maxLength={200}
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs text-mute">متن سفارش</span>
            <textarea
              className="input-field min-h-[160px] resize-y leading-7"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={PLACEHOLDER}
              required
              minLength={10}
              maxLength={4000}
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs text-mute">تعداد تقریبی (اختیاری)</span>
              <input
                className="input-field"
                value={quantityHint}
                onChange={(e) => setQuantityHint(e.target.value)}
                placeholder="مثلاً ۲۰ عدد"
                maxLength={80}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs text-mute">بودجه تقریبی (اختیاری)</span>
              <input
                className="input-field"
                value={budgetHint}
                onChange={(e) => setBudgetHint(e.target.value)}
                placeholder="مثلاً تا ۴۵ میلیون برای هر دستگاه"
                maxLength={120}
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line/50 pt-4">
            <p className="text-xs text-mute">
              وضعیت اولیه: ثبت‌شده → بررسی ادمین → آماده پرداخت
            </p>
            <button
              type="submit"
              disabled={busy}
              className="rounded-2xl bg-accent px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-55"
            >
              {busy ? "در حال ثبت…" : "ثبت سفارش متنی"}
            </button>
          </div>
        </form>
      </section>

      <section className="mt-10">
        <h2 className="font-display text-lg font-semibold">سفارش‌های قبلی</h2>
        {loading ? (
          <p className="mt-4 text-sm text-mute">در حال بارگذاری…</p>
        ) : orders.length === 0 ? (
          <p className="mt-4 text-sm text-mute">هنوز سفارش متنی ثبت نکرده‌اید.</p>
        ) : (
          <div className="mt-4 space-y-4">
            {orders.map((o) => (
              <a
                key={o.id}
                href={`/orders/request/${o.id}`}
                className="block rounded-[22px] border border-line/80 bg-panel/50 p-5 transition hover:border-accent/35"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-white/90">
                      {o.title}
                    </p>
                    <p className="mt-1 text-sm text-accent/90">
                      {o.statusLabel || o.status}
                      {o.canPay ? " · آماده پرداخت" : ""}
                    </p>
                    <p className="mt-1 text-xs text-mute">
                      {new Date(o.createdAt).toLocaleString("fa-IR")}
                    </p>
                  </div>
                </div>
                <p className="mt-3 line-clamp-2 whitespace-pre-wrap text-xs leading-6 text-mute">
                  {o.description}
                </p>
              </a>
            ))}
          </div>
        )}
      </section>
    </AppShell>
  );
}
