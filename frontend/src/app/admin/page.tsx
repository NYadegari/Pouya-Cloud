"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { formatPrice, type Product } from "@/lib/format";

type CategoryMeta = { key: string; labelFa: string };

type FormState = {
  title: string;
  slug: string;
  description: string;
  price: string;
  brand: string;
  category: string;
  source: "owned" | "external";
  inStock: boolean;
  imageUrl: string;
};

const emptyForm = (): FormState => ({
  title: "",
  slug: "",
  description: "",
  price: "",
  brand: "",
  category: "phones",
  source: "owned",
  inStock: true,
  imageUrl: "",
});

function fromProduct(p: Product): FormState {
  return {
    title: p.title || "",
    slug: p.slug || "",
    description: p.description || "",
    price: String(p.price ?? ""),
    brand: p.brand || "",
    category: p.category || "phones",
    source: (p.source as "owned" | "external") || "owned",
    inStock: Boolean(p.inStock),
    imageUrl: p.imageUrl || "",
  };
}

export default function AdminPanelPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [adminName, setAdminName] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<CategoryMeta[]>([]);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [formOpen, setFormOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"products" | "orders">("products");
  const [orders, setOrders] = useState<
    Array<{
      id: string;
      status: string;
      statusLabel?: string;
      total: number;
      currency: string;
      items: Array<{ title?: string }>;
      createdAt: string;
    }>
  >([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.adminProducts({
        q: query.trim() || undefined,
        category: categoryFilter || undefined,
        limit: 400,
      });
      setProducts(data.products || []);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "بارگذاری ناموفق";
      if (msg.toLowerCase().includes("admin") || msg.includes("401") || msg.includes("Authentication")) {
        router.replace("/admin/login");
        return;
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [query, categoryFilter, router]);

  useEffect(() => {
    (async () => {
      try {
        const me = await api.adminMe();
        setAdminName(me.admin?.username || "admin");
        const meta = await api.adminMeta();
        setCategories(meta.categories || []);
        setReady(true);
      } catch {
        router.replace("/admin/login");
      }
    })();
  }, [router]);

  useEffect(() => {
    if (ready) load();
  }, [ready, load]);

  const categoryLabel = useMemo(() => {
    const map = Object.fromEntries(categories.map((c) => [c.key, c.labelFa]));
    return (key?: string | null) => (key ? map[key] || key : "—");
  }, [categories]);

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm());
    setFormOpen(true);
    setInfo(null);
    setError(null);
  }

  function openEdit(p: Product) {
    setEditingId(p.id);
    setForm(fromProduct(p));
    setFormOpen(true);
    setInfo(null);
    setError(null);
  }

  async function onSave(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = {
        title: form.title.trim(),
        slug: form.slug.trim() || undefined,
        description: form.description.trim(),
        price: Number(form.price),
        brand: form.brand.trim() || null,
        category: form.category || null,
        source: form.source,
        inStock: form.inStock,
        imageUrl: form.imageUrl.trim() || null,
      };
      if (!body.title || Number.isNaN(body.price)) {
        throw new Error("عنوان و قیمت معتبر لازم است");
      }
      if (editingId) {
        await api.adminUpdateProduct(editingId, body);
        setInfo("کالا به‌روزرسانی شد.");
      } else {
        await api.adminCreateProduct(body);
        setInfo("کالای جدید اضافه شد.");
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "ذخیره ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

  async function onDelete(p: Product) {
    if (!window.confirm(`حذف «${p.title}»؟`)) return;
    setBusy(true);
    setError(null);
    try {
      await api.adminDeleteProduct(p.id);
      setInfo("کالا حذف شد.");
      if (editingId === p.id) setFormOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "حذف ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

  async function onLogout() {
    await api.adminLogout().catch(() => {});
    router.replace("/admin/login");
  }

  async function onReindex() {
    setBusy(true);
    try {
      const r = await api.adminReindex();
      setInfo(`ایندکس وکتور بازسازی شد (${r.updated}/${r.total}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "بازسازی ناموفق");
    } finally {
      setBusy(false);
    }
  }

  const loadOrders = useCallback(async () => {
    setOrdersLoading(true);
    setError(null);
    try {
      const data = await api.adminOrders();
      setOrders(data.orders || []);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "بارگذاری سفارش‌ها ناموفق";
      if (msg.toLowerCase().includes("admin") || msg.includes("401")) {
        router.replace("/admin/login");
        return;
      }
      setError(msg);
    } finally {
      setOrdersLoading(false);
    }
  }, [router]);

  useEffect(() => {
    if (ready && tab === "orders") loadOrders();
  }, [ready, tab, loadOrders]);

  async function updateOrderStatus(id: string, status: string) {
    setBusy(true);
    setError(null);
    try {
      await api.adminUpdateOrder(id, { status });
      setInfo("وضعیت سفارش به‌روز شد.");
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : "به‌روزرسانی ناموفق");
    } finally {
      setBusy(false);
    }
  }

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-mute">
        در حال بررسی دسترسی ادمین…
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-line/60 bg-ink/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <div>
            <p className="text-xs text-accent">پنل ادمین</p>
            <p className="font-display text-sm font-semibold">
              پنل مدیریت · {adminName}
            </p>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <a href="/shop" className="text-mute hover:text-white">
              فروشگاه
            </a>
            <button type="button" onClick={onLogout} className="btn-ghost py-2">
              خروج
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-5 py-8">
        <div className="flex gap-2 border-b border-line/60 pb-3">
          <button
            type="button"
            onClick={() => setTab("products")}
            className={`rounded-xl px-4 py-2 text-sm ${
              tab === "products"
                ? "bg-accent font-semibold text-ink"
                : "text-mute hover:text-white"
            }`}
          >
            کالاها
          </button>
          <button
            type="button"
            onClick={() => setTab("orders")}
            className={`rounded-xl px-4 py-2 text-sm ${
              tab === "orders"
                ? "bg-accent font-semibold text-ink"
                : "text-mute hover:text-white"
            }`}
          >
            سفارش‌ها
          </button>
        </div>

        {error && (
          <p className="rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </p>
        )}
        {info && (
          <p className="rounded-2xl border border-accent/25 bg-accent/5 px-4 py-3 text-sm text-accent">
            {info}
          </p>
        )}

        {tab === "orders" ? (
          <div className="space-y-4">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl font-semibold">سفارش‌ها</h1>
                <p className="mt-1 text-sm text-mute">
                  تغییر وضعیت برای پیگیری توسط کاربر
                </p>
              </div>
              <button
                type="button"
                onClick={loadOrders}
                disabled={ordersLoading || busy}
                className="btn-ghost"
              >
                تازه‌سازی
              </button>
            </div>
            {ordersLoading ? (
              <p className="text-sm text-mute">در حال بارگذاری…</p>
            ) : orders.length === 0 ? (
              <p className="text-sm text-mute">هنوز سفارشی ثبت نشده.</p>
            ) : (
              <div className="space-y-3">
                {orders.map((o) => (
                  <div
                    key={o.id}
                    className="rounded-[20px] border border-line/70 bg-panel/40 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-mute" dir="ltr">
                          #{o.id.slice(0, 12)}…
                        </p>
                        <p className="mt-1 text-sm">
                          {(o.items || [])
                            .map((i) => i.title)
                            .filter(Boolean)
                            .join("، ") || "—"}
                        </p>
                        <p className="mt-1 text-xs text-mute">
                          {new Date(o.createdAt).toLocaleString("fa-IR")} ·{" "}
                          <span dir="ltr">
                            {formatPrice(o.total, o.currency)}
                          </span>
                        </p>
                      </div>
                      <select
                        className="input-field w-auto text-sm"
                        value={o.status}
                        disabled={busy}
                        onChange={(e) =>
                          updateOrderStatus(o.id, e.target.value)
                        }
                      >
                        <option value="pending">در انتظار تأیید</option>
                        <option value="confirmed">تأیید شده</option>
                        <option value="fulfilled">تحویل / تکمیل</option>
                        <option value="cancelled">لغو شده</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-semibold">کاتالوگ</h1>
            <p className="mt-1 text-sm text-mute">
              افزودن، ویرایش و حذف کالاها
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onReindex} disabled={busy} className="btn-ghost">
              بازسازی وکتور
            </button>
            <button type="button" onClick={openCreate} className="rounded-2xl bg-accent px-4 py-2.5 text-sm font-semibold text-ink">
              کالای جدید
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            className="input-field flex-1"
            placeholder="جست‌وجو عنوان، برند، slug…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && load()}
          />
          <select
            className="input-field sm:w-48"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="">همه دسته‌ها</option>
            {categories.map((c) => (
              <option key={c.key} value={c.key}>
                {c.labelFa}
              </option>
            ))}
          </select>
          <button type="button" onClick={load} className="btn-ghost shrink-0">
            فیلتر
          </button>
        </div>

        {formOpen && (
          <form
            onSubmit={onSave}
            className="glass animate-in space-y-4 rounded-[24px] p-5 sm:p-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">
                {editingId ? "ویرایش کالا" : "افزودن کالا"}
              </h2>
              <button
                type="button"
                className="text-sm text-mute hover:text-white"
                onClick={() => setFormOpen(false)}
              >
                بستن
              </button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5 text-sm sm:col-span-2">
                <span className="text-mute">عنوان</span>
                <input
                  className="input-field"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  required
                />
              </label>
              <label className="space-y-1.5 text-sm">
                <span className="text-mute">Slug (اختیاری)</span>
                <input
                  className="input-field"
                  dir="ltr"
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value })}
                />
              </label>
              <label className="space-y-1.5 text-sm">
                <span className="text-mute">قیمت (تومان)</span>
                <input
                  className="input-field"
                  dir="ltr"
                  inputMode="numeric"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  required
                />
              </label>
              <label className="space-y-1.5 text-sm">
                <span className="text-mute">برند</span>
                <input
                  className="input-field"
                  value={form.brand}
                  onChange={(e) => setForm({ ...form, brand: e.target.value })}
                />
              </label>
              <label className="space-y-1.5 text-sm">
                <span className="text-mute">دسته</span>
                <select
                  className="input-field"
                  value={form.category}
                  onChange={(e) =>
                    setForm({ ...form, category: e.target.value })
                  }
                >
                  {categories.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.labelFa}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5 text-sm">
                <span className="text-mute">منبع</span>
                <select
                  className="input-field"
                  value={form.source}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      source: e.target.value as "owned" | "external",
                    })
                  }
                >
                  <option value="owned">موجودی خودی</option>
                  <option value="external">پیشنهاد بیرونی</option>
                </select>
              </label>
              <label className="flex items-center gap-3 text-sm sm:col-span-2">
                <input
                  type="checkbox"
                  checked={form.inStock}
                  onChange={(e) =>
                    setForm({ ...form, inStock: e.target.checked })
                  }
                />
                <span>موجود در انبار</span>
              </label>
              <label className="space-y-1.5 text-sm sm:col-span-2">
                <span className="text-mute">آدرس تصویر</span>
                <input
                  className="input-field"
                  dir="ltr"
                  value={form.imageUrl}
                  onChange={(e) =>
                    setForm({ ...form, imageUrl: e.target.value })
                  }
                  placeholder="https://..."
                />
              </label>
              <label className="space-y-1.5 text-sm sm:col-span-2">
                <span className="text-mute">توضیحات</span>
                <textarea
                  className="input-field min-h-28"
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-3">
              <button type="submit" disabled={busy} className="btn-primary max-w-xs">
                {busy ? "در حال ذخیره…" : "ذخیره"}
              </button>
              {editingId && (
                <button
                  type="button"
                  disabled={busy}
                  className="rounded-2xl border border-red-500/30 px-4 py-2.5 text-sm text-red-300 hover:bg-red-500/10"
                  onClick={() => {
                    const p = products.find((x) => x.id === editingId);
                    if (p) onDelete(p);
                  }}
                >
                  حذف این کالا
                </button>
              )}
            </div>
          </form>
        )}

        <div className="overflow-hidden rounded-[24px] border border-line/70">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-right text-sm">
              <thead className="bg-panel/80 text-xs text-mute">
                <tr>
                  <th className="px-4 py-3 font-medium">کالا</th>
                  <th className="px-4 py-3 font-medium">دسته</th>
                  <th className="px-4 py-3 font-medium">قیمت</th>
                  <th className="px-4 py-3 font-medium">وضعیت</th>
                  <th className="px-4 py-3 font-medium">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-mute">
                      در حال بارگذاری…
                    </td>
                  </tr>
                ) : products.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-mute">
                      کالایی نیست.
                    </td>
                  </tr>
                ) : (
                  products.map((p) => (
                    <tr
                      key={p.id}
                      className="border-t border-line/50 hover:bg-panel/40"
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium">{p.title}</p>
                        <p className="text-xs text-mute">
                          {p.brand || "—"} · <span dir="ltr">{p.slug}</span>
                        </p>
                      </td>
                      <td className="px-4 py-3 text-mute">
                        {categoryLabel(p.category)}
                      </td>
                      <td className="px-4 py-3" dir="ltr">
                        {formatPrice(p.price, p.currency)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] ${
                            p.inStock
                              ? "bg-accent/15 text-accent"
                              : "bg-red-500/15 text-red-300"
                          }`}
                        >
                          {p.inStock ? "موجود" : "ناموجود"}
                        </span>
                        <span className="mr-2 text-[11px] text-mute">
                          {p.source === "owned" ? "خودی" : "بیرونی"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            className="text-accent hover:underline"
                            onClick={() => openEdit(p)}
                          >
                            ویرایش
                          </button>
                          <button
                            type="button"
                            className="text-red-300 hover:underline"
                            onClick={() => onDelete(p)}
                          >
                            حذف
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {!loading && (
          <p className="text-xs text-mute">
            {products.length.toLocaleString("fa-IR")} کالا در لیست
          </p>
        )}
          </>
        )}
      </main>
    </div>
  );
}
