"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { formatPrice, type Product, type ColorVariant } from "@/lib/format";

type CategoryMeta = { key: string; labelFa: string };

type VariantForm = {
  id: string;
  name: string;
  hex: string;
  price: string;
  inStock: boolean;
  imageUrl: string;
};

type FormState = {
  title: string;
  slug: string;
  subtitle: string;
  description: string;
  longDescription: string;
  price: string;
  brand: string;
  category: string;
  source: "owned" | "external";
  inStock: boolean;
  featured: boolean;
  imageUrl: string;
  imagesText: string;
  highlightsText: string;
  warranty: string;
  rating: string;
  reviewCount: string;
  variants: VariantForm[];
};

const emptyVariant = (): VariantForm => ({
  id: "",
  name: "",
  hex: "#64748b",
  price: "",
  inStock: true,
  imageUrl: "",
});

const emptyForm = (): FormState => ({
  title: "",
  slug: "",
  subtitle: "",
  description: "",
  longDescription: "",
  price: "",
  brand: "",
  category: "phones",
  source: "owned",
  inStock: true,
  featured: false,
  imageUrl: "",
  imagesText: "",
  highlightsText: "",
  warranty: "",
  rating: "",
  reviewCount: "",
  variants: [],
});

function fromProduct(p: Product): FormState {
  return {
    title: p.title || "",
    slug: p.slug || "",
    subtitle: p.subtitle || "",
    description: p.description || "",
    longDescription: p.longDescription || "",
    price: String(p.price ?? ""),
    brand: p.brand || "",
    category: p.category || "phones",
    source: (p.source as "owned" | "external") || "owned",
    inStock: Boolean(p.inStock),
    featured: Boolean(p.featured),
    imageUrl: p.imageUrl || "",
    imagesText: (p.images || []).join("\n"),
    highlightsText: (p.highlights || []).join("\n"),
    warranty: p.warranty || "",
    rating: p.rating ? String(p.rating) : "",
    reviewCount: p.reviewCount ? String(p.reviewCount) : "",
    variants: (p.colorVariants || []).map((v: ColorVariant) => ({
      id: v.id || "",
      name: v.name || "",
      hex: v.hex || "#64748b",
      price: String(v.price ?? ""),
      inStock: Boolean(v.inStock),
      imageUrl: v.imageUrl || "",
    })),
  };
}

export default function AdminPanelPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [adminName, setAdminName] = useState("");
  const [adminRoleLabel, setAdminRoleLabel] = useState("");
  const [permissions, setPermissions] = useState<string[]>([]);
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
  const [tab, setTab] = useState<
    "products" | "orders" | "social" | "staff"
  >("products");
  const [staffList, setStaffList] = useState<
    Array<{
      id: string;
      username: string;
      displayName: string;
      role: string;
      roleLabel: string;
      isActive: boolean;
      shopName?: string | null;
      createdAt?: string;
    }>
  >([]);
  const [staffRoles, setStaffRoles] = useState<
    Array<{ key: string; labelFa: string }>
  >([]);
  const [staffLoading, setStaffLoading] = useState(false);
  const [staffForm, setStaffForm] = useState({
    username: "",
    password: "",
    displayName: "",
    role: "seller",
    shopName: "",
  });
  const [orders, setOrders] = useState<
    Array<{
      id: string;
      status: string;
      statusLabel?: string;
      total: number;
      currency: string;
      items: Array<{ title?: string; quantity?: number; colorName?: string | null }>;
      createdAt: string;
      customer?: {
        id: string;
        name: string;
        phone?: string | null;
        email?: string | null;
        address?: string | null;
      } | null;
    }>
  >([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  type AdminAnswer = {
    id: string;
    body: string;
    createdAt: string;
    admin?: { id: string; username: string } | null;
  };
  type AdminQuestion = {
    id: string;
    body: string;
    createdAt: string;
    product?: { id: string; slug: string; title: string };
    user: { id: string; name: string };
    answers: AdminAnswer[];
  };
  type AdminReview = {
    id: string;
    rating: number;
    body: string;
    createdAt: string;
    user: { id: string; name: string };
    product?: { id: string; slug: string; title: string };
  };
  const [questions, setQuestions] = useState<AdminQuestion[]>([]);
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [socialLoading, setSocialLoading] = useState(false);
  const [unansweredOnly, setUnansweredOnly] = useState(true);
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [inboxMode, setInboxMode] = useState<"questions" | "reviews">(
    "questions"
  );
  const [inboxProductId, setInboxProductId] = useState("");
  const [socialPanel, setSocialPanel] = useState<{
    id: string;
    title: string;
    slug: string;
  } | null>(null);
  const [panelTab, setPanelTab] = useState<"reviews" | "questions">(
    "questions"
  );
  const [panelReviews, setPanelReviews] = useState<AdminReview[]>([]);
  const [panelQuestions, setPanelQuestions] = useState<AdminQuestion[]>([]);
  const [panelLoading, setPanelLoading] = useState(false);
  const [panelCounts, setPanelCounts] = useState({
    reviews: 0,
    questions: 0,
    unanswered: 0,
  });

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
        const staff = me.admin || {};
        setAdminName(staff.displayName || staff.username || "staff");
        setAdminRoleLabel(staff.roleLabel || staff.role || "");
        const perms: string[] = staff.permissions || [];
        setPermissions(perms);
        const defaultTab =
          staff.defaultTab === "orders" ||
          staff.defaultTab === "social" ||
          staff.defaultTab === "staff" ||
          staff.defaultTab === "products"
            ? staff.defaultTab
            : "products";
        setTab(defaultTab);
        if (perms.includes("*") || perms.includes("meta:read")) {
          const meta = await api.adminMeta();
          setCategories(meta.categories || []);
        }
        setReady(true);
      } catch {
        router.replace("/admin/login");
      }
    })();
  }, [router]);

  const can = useCallback(
    (permission: string) => {
      if (permissions.includes("*")) return true;
      return permissions.includes(permission);
    },
    [permissions]
  );

  useEffect(() => {
    if (ready && can("products:read") && tab === "products") load();
  }, [ready, load, can, tab]);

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
        subtitle: form.subtitle.trim(),
        description: form.description.trim(),
        longDescription: form.longDescription.trim(),
        price: Number(form.price),
        brand: form.brand.trim() || null,
        category: form.category || null,
        source: form.source,
        inStock: form.inStock,
        featured: form.featured,
        imageUrl: form.imageUrl.trim() || null,
        images: form.imagesText
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
        highlights: form.highlightsText
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
        warranty: form.warranty.trim(),
        rating: form.rating ? Number(form.rating) : undefined,
        reviewCount: form.reviewCount ? Number(form.reviewCount) : undefined,
        colorVariants: form.variants
          .filter((v) => v.name.trim() && v.price !== "")
          .map((v, i) => ({
            id:
              v.id.trim() ||
              v.name.trim().toLowerCase().replace(/\s+/g, "-") ||
              `color-${i + 1}`,
            name: v.name.trim(),
            hex: v.hex.trim() || "#64748b",
            price: Number(v.price),
            inStock: v.inStock,
            imageUrl: v.imageUrl.trim() || null,
          })),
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

  const loadQuestions = useCallback(async () => {
    setSocialLoading(true);
    setError(null);
    try {
      const data = await api.adminQuestions({
        unanswered: unansweredOnly,
        productId: inboxProductId || undefined,
      });
      setQuestions(data.questions || []);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "بارگذاری پرسش‌ها ناموفق";
      if (msg.toLowerCase().includes("admin") || msg.includes("401")) {
        router.replace("/admin/login");
        return;
      }
      setError(msg);
    } finally {
      setSocialLoading(false);
    }
  }, [unansweredOnly, inboxProductId, router]);

  const loadReviews = useCallback(async () => {
    setSocialLoading(true);
    setError(null);
    try {
      const data = await api.adminReviews({
        productId: inboxProductId || undefined,
      });
      setReviews(data.reviews || []);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "بارگذاری دیدگاه‌ها ناموفق";
      if (msg.toLowerCase().includes("admin") || msg.includes("401")) {
        router.replace("/admin/login");
        return;
      }
      setError(msg);
    } finally {
      setSocialLoading(false);
    }
  }, [inboxProductId, router]);

  const loadProductSocial = useCallback(async (productId: string) => {
    setPanelLoading(true);
    setError(null);
    try {
      const data = await api.adminProductSocial(productId);
      setPanelReviews(data.reviews || []);
      setPanelQuestions(data.questions || []);
      setPanelCounts(
        data.counts || {
          reviews: data.reviews?.length || 0,
          questions: data.questions?.length || 0,
          unanswered: (data.questions || []).filter(
            (q: AdminQuestion) => !(q.answers || []).length
          ).length,
        }
      );
      if (data.product) {
        setSocialPanel({
          id: data.product.id,
          title: data.product.title,
          slug: data.product.slug,
        });
      }
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "بارگذاری نظرات و پرسش‌ها ناموفق"
      );
    } finally {
      setPanelLoading(false);
    }
  }, []);

  const loadStaff = useCallback(async () => {
    setStaffLoading(true);
    setError(null);
    try {
      const data = await api.adminStaff();
      setStaffList(data.staff || []);
      setStaffRoles(data.roles || []);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "بارگذاری کارکنان ناموفق";
      if (msg.toLowerCase().includes("admin") || msg.includes("401")) {
        router.replace("/admin/login");
        return;
      }
      setError(msg);
    } finally {
      setStaffLoading(false);
    }
  }, [router]);

  useEffect(() => {
    if (ready && tab === "orders") loadOrders();
  }, [ready, tab, loadOrders]);

  useEffect(() => {
    if (
      ready &&
      tab === "staff" &&
      (can("staff:manage") || can("shop_staff:manage"))
    )
      loadStaff();
  }, [ready, tab, loadStaff, can]);

  useEffect(() => {
    if (ready && tab === "social") {
      if (inboxMode === "questions") loadQuestions();
      else loadReviews();
    }
  }, [ready, tab, inboxMode, loadQuestions, loadReviews]);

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

  async function openProductSocial(
    p: { id: string; title: string; slug: string },
    prefer: "reviews" | "questions" = "questions"
  ) {
    setSocialPanel(p);
    setPanelTab(prefer);
    setInfo(null);
    await loadProductSocial(p.id);
  }

  async function submitAdminAnswer(questionId: string) {
    const text = (answerDrafts[questionId] || "").trim();
    if (!text) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.adminAnswerQuestion(questionId, { body: text });
      const answer: AdminAnswer = {
        id: res.answer.id,
        body: res.answer.body,
        createdAt: res.answer.createdAt || new Date().toISOString(),
        admin: res.answer.admin || {
          id: "admin",
          username: adminName || "admin",
        },
      };

      const mergeAnswer = (list: AdminQuestion[]) =>
        list.map((q) => {
          if (q.id !== questionId) return q;
          const already = (q.answers || []).some((a) => a.id === answer.id);
          if (already) return q;
          return { ...q, answers: [...(q.answers || []), answer] };
        });

      setQuestions((prev) => mergeAnswer(prev));
      setPanelQuestions((prev) => {
        const next = mergeAnswer(prev);
        setPanelCounts((c) => ({
          ...c,
          questions: next.length,
          unanswered: next.filter((q) => !(q.answers || []).length).length,
        }));
        return next;
      });
      setAnswerDrafts((d) => ({ ...d, [questionId]: "" }));
      setInfo("پاسخ ثبت شد.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "ثبت پاسخ ناموفق");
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
            <p className="text-xs text-accent">پنل کارکنان</p>
            <p className="font-display text-sm font-semibold">
              {adminName}
              {adminRoleLabel ? ` · ${adminRoleLabel}` : ""}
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
        <div className="flex flex-wrap gap-2 border-b border-line/60 pb-3">
          {can("products:read") && (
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
          )}
          {can("orders:read") && (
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
          )}
          {(can("qa:read") || can("reviews:read")) && (
            <button
              type="button"
              onClick={() => setTab("social")}
              className={`rounded-xl px-4 py-2 text-sm ${
                tab === "social"
                  ? "bg-accent font-semibold text-ink"
                  : "text-mute hover:text-white"
              }`}
            >
              نظرات و پرسش‌ها
            </button>
          )}
          {(can("staff:manage") || can("shop_staff:manage")) && (
            <button
              type="button"
              onClick={() => setTab("staff")}
              className={`rounded-xl px-4 py-2 text-sm ${
                tab === "staff"
                  ? "bg-accent font-semibold text-ink"
                  : "text-mute hover:text-white"
              }`}
            >
              کارکنان
              {staffList.some((s) => !s.isActive) ? " · درخواست" : ""}
            </button>
          )}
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

        {tab === "staff" ? (
          <div className="space-y-5">
            <div>
              <h1 className="font-display text-2xl font-semibold">کارکنان</h1>
              <p className="mt-1 text-sm text-mute">
                {can("staff:manage")
                  ? "ساخت حساب، تغییر نقش و فعال‌سازی کارکنان کل پلتفرم."
                  : "تأیید یا رد فروشنده و پشتیبان فروشگاه خودتان."}
              </p>
            </div>

            <form
              className="glass space-y-3 rounded-[24px] p-5"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                setError(null);
                try {
                  await api.adminCreateStaff({
                    username: staffForm.username,
                    password: staffForm.password,
                    displayName: staffForm.displayName || undefined,
                    role: staffForm.role,
                    shopName: staffForm.shopName || undefined,
                  });
                  setStaffForm({
                    username: "",
                    password: "",
                    displayName: "",
                    role: "seller",
                    shopName: "",
                  });
                  setInfo("حساب ساخته شد.");
                  await loadStaff();
                } catch (err) {
                  setError(
                    err instanceof Error ? err.message : "ساخت حساب ناموفق"
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              <h2 className="font-display text-lg font-semibold">
                حساب جدید
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  className="input-field"
                  placeholder="نام کاربری"
                  dir="ltr"
                  value={staffForm.username}
                  onChange={(e) =>
                    setStaffForm((s) => ({ ...s, username: e.target.value }))
                  }
                  required
                />
                <input
                  className="input-field"
                  placeholder="رمز عبور (حداقل ۸)"
                  type="password"
                  dir="ltr"
                  value={staffForm.password}
                  onChange={(e) =>
                    setStaffForm((s) => ({ ...s, password: e.target.value }))
                  }
                  required
                  minLength={8}
                />
                <input
                  className="input-field"
                  placeholder="نام نمایشی"
                  value={staffForm.displayName}
                  onChange={(e) =>
                    setStaffForm((s) => ({
                      ...s,
                      displayName: e.target.value,
                    }))
                  }
                />
                <select
                  className="input-field"
                  value={staffForm.role}
                  onChange={(e) =>
                    setStaffForm((s) => ({ ...s, role: e.target.value }))
                  }
                >
                  {(staffRoles.length
                    ? staffRoles
                    : [
                        { key: "seller", labelFa: "فروشنده" },
                        { key: "support", labelFa: "پشتیبان" },
                      ]
                  ).map((r) => (
                    <option key={r.key} value={r.key}>
                      {r.labelFa}
                    </option>
                  ))}
                </select>
                {can("staff:manage") &&
                  (staffForm.role === "seller" ||
                    staffForm.role === "super_seller" ||
                    staffForm.role === "support") && (
                  <input
                    className="input-field sm:col-span-2"
                    placeholder="نام فروشگاه (برای فروشنده / سوپرفروشنده)"
                    value={staffForm.shopName}
                    onChange={(e) =>
                      setStaffForm((s) => ({ ...s, shopName: e.target.value }))
                    }
                  />
                )}
              </div>
              <button
                type="submit"
                disabled={busy}
                className="rounded-2xl bg-accent px-4 py-2.5 text-sm font-semibold text-ink disabled:opacity-50"
              >
                ساخت حساب
              </button>
            </form>

            {staffLoading ? (
              <p className="text-sm text-mute">در حال بارگذاری…</p>
            ) : (
              <div className="overflow-x-auto rounded-[24px] border border-line/60">
                <table className="w-full min-w-[640px] text-right text-sm">
                  <thead className="bg-white/5 text-mute">
                    <tr>
                      <th className="px-4 py-3 font-medium">کاربر</th>
                      <th className="px-4 py-3 font-medium">نقش</th>
                      <th className="px-4 py-3 font-medium">فروشگاه</th>
                      <th className="px-4 py-3 font-medium">وضعیت</th>
                      <th className="px-4 py-3 font-medium">عملیات</th>
                    </tr>
                  </thead>
                  <tbody>
                    {staffList.map((s) => (
                      <tr key={s.id} className="border-t border-line/50">
                        <td className="px-4 py-3">
                          <p className="font-medium">{s.displayName}</p>
                          <p className="font-mono text-xs text-mute" dir="ltr">
                            {s.username}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          {can("staff:manage") ? (
                            <select
                              className="input-field py-1.5 text-xs"
                              value={s.role}
                              disabled={busy}
                              onChange={async (e) => {
                                setBusy(true);
                                try {
                                  await api.adminUpdateStaff(s.id, {
                                    role: e.target.value,
                                  });
                                  await loadStaff();
                                } catch (err) {
                                  setError(
                                    err instanceof Error
                                      ? err.message
                                      : "تغییر نقش ناموفق"
                                  );
                                } finally {
                                  setBusy(false);
                                }
                              }}
                            >
                              {(staffRoles.length
                                ? staffRoles
                                : [{ key: s.role, labelFa: s.roleLabel }]
                              ).map((r) => (
                                <option key={r.key} value={r.key}>
                                  {r.labelFa}
                                </option>
                              ))}
                            </select>
                          ) : (
                            s.roleLabel
                          )}
                        </td>
                        <td className="px-4 py-3 text-mute">
                          {s.shopName || "—"}
                        </td>
                        <td className="px-4 py-3">
                          {s.isActive ? (
                            <span className="text-emerald-300">فعال</span>
                          ) : (
                            <span className="text-amber-300">
                              در انتظار تأیید
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            disabled={busy}
                            className="btn-ghost py-1.5 text-xs"
                            onClick={async () => {
                              setBusy(true);
                              try {
                                await api.adminUpdateStaff(s.id, {
                                  isActive: !s.isActive,
                                });
                                await loadStaff();
                              } catch (err) {
                                setError(
                                  err instanceof Error
                                    ? err.message
                                    : "تغییر وضعیت ناموفق"
                                );
                              } finally {
                                setBusy(false);
                              }
                            }}
                          >
                            {s.isActive ? "غیرفعال کردن" : "تأیید نقش"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : tab === "orders" ? (
          <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h1 className="font-display text-2xl font-semibold">سفارش‌ها</h1>
                <p className="mt-1 text-sm text-mute">
                  سفارش‌ها را کاربران از فروشگاه / سبد / صفحهٔ سفارش‌ها ثبت
                  می‌کنند؛ اینجا وضعیت را تأیید یا پیگیری کنید.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a href="/shop" className="btn-ghost" target="_blank" rel="noreferrer">
                  ثبت سفارش تستی (فروشگاه)
                </a>
                <button
                  type="button"
                  onClick={loadOrders}
                  disabled={ordersLoading || busy}
                  className="btn-ghost"
                >
                  تازه‌سازی
                </button>
              </div>
            </div>
            {ordersLoading ? (
              <p className="text-sm text-mute">در حال بارگذاری…</p>
            ) : orders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line/60 px-4 py-10 text-center">
                <p className="text-sm text-white/80">هنوز سفارشی ثبت نشده</p>
                <p className="mt-2 text-xs text-mute">
                  با حساب کاربری وارد شوید، کالا را به سبد اضافه کنید و از
                  «سفارش‌ها» یا «سبد خرید» ثبت کنید؛ بعد اینجا ظاهر می‌شود.
                </p>
                <a
                  href="/orders"
                  className="mt-4 inline-flex rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-ink"
                  target="_blank"
                  rel="noreferrer"
                >
                  رفتن به صفحهٔ سفارش‌های کاربر
                </a>
              </div>
            ) : (
              <div className="space-y-3">
                {orders.map((o) => (
                  <div
                    key={o.id}
                    className="rounded-[20px] border border-line/70 bg-panel/40 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <p className="text-xs text-mute" dir="ltr">
                          #{o.id.slice(0, 12)}…
                        </p>
                        <p className="text-sm font-medium">
                          {o.customer?.name || "کاربر"}
                          {o.customer?.phone ? (
                            <span className="mr-2 text-xs text-mute" dir="ltr">
                              · {o.customer.phone}
                            </span>
                          ) : null}
                        </p>
                        {o.customer?.address && (
                          <p className="text-xs text-mute line-clamp-2">
                            {o.customer.address}
                          </p>
                        )}
                        <p className="text-sm text-white/90">
                          {(o.items || [])
                            .map((i) =>
                              [
                                i.title,
                                i.colorName ? `(${i.colorName})` : null,
                                i.quantity && i.quantity > 1
                                  ? `×${i.quantity}`
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(" ")
                            )
                            .filter(Boolean)
                            .join("، ") || "—"}
                        </p>
                        <p className="text-xs text-mute">
                          {new Date(o.createdAt).toLocaleString("fa-IR")} ·{" "}
                          <span dir="ltr">
                            {formatPrice(o.total, o.currency)}
                          </span>
                        </p>
                      </div>
                      {can("orders:update") ? (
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
                      ) : (
                        <span className="rounded-lg bg-white/5 px-3 py-2 text-xs text-mute">
                          {o.statusLabel || o.status}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : tab === "social" ? (
          <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h1 className="font-display text-2xl font-semibold">
                  نظرات و پرسش‌ها
                </h1>
                <p className="mt-1 text-sm text-mute">
                  دیدگاه‌ها را ببینید و به پرسش‌های هر کالا پاسخ دهید. از لیست
                  کالاها هم می‌توانید همان کالا را باز کنید.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  className="input-field w-auto min-w-[180px] text-sm"
                  value={inboxProductId}
                  onChange={(e) => setInboxProductId(e.target.value)}
                >
                  <option value="">همه کالاها</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    inboxMode === "questions" ? loadQuestions() : loadReviews()
                  }
                  disabled={socialLoading || busy}
                  className="btn-ghost"
                >
                  تازه‌سازی
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setInboxMode("questions")}
                className={`rounded-xl px-4 py-2 text-sm ${
                  inboxMode === "questions"
                    ? "bg-accent font-semibold text-ink"
                    : "border border-line text-mute hover:text-white"
                }`}
              >
                پرسش‌ها
              </button>
              <button
                type="button"
                onClick={() => setInboxMode("reviews")}
                className={`rounded-xl px-4 py-2 text-sm ${
                  inboxMode === "reviews"
                    ? "bg-accent font-semibold text-ink"
                    : "border border-line text-mute hover:text-white"
                }`}
              >
                دیدگاه‌ها
              </button>
              {inboxMode === "questions" && (
                <label className="mr-auto flex items-center gap-2 text-sm text-mute">
                  <input
                    type="checkbox"
                    checked={unansweredOnly}
                    onChange={(e) => setUnansweredOnly(e.target.checked)}
                  />
                  فقط بدون پاسخ
                </label>
              )}
            </div>

            {socialLoading ? (
              <p className="text-sm text-mute">در حال بارگذاری…</p>
            ) : inboxMode === "reviews" ? (
              reviews.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-line/60 px-4 py-10 text-center">
                  <p className="text-sm text-white/80">دیدگاهی ثبت نشده</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {reviews.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-[20px] border border-line/70 bg-panel/40 p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          {r.product && (
                            <button
                              type="button"
                              className="text-sm font-medium text-accent hover:underline"
                              onClick={() =>
                                openProductSocial(
                                  {
                                    id: r.product!.id,
                                    title: r.product!.title,
                                    slug: r.product!.slug,
                                  },
                                  "reviews"
                                )
                              }
                            >
                              {r.product.title}
                            </button>
                          )}
                          <p className="mt-1 text-xs text-mute">
                            {r.user?.name || "کاربر"} ·{" "}
                            {new Date(r.createdAt).toLocaleString("fa-IR")}
                          </p>
                        </div>
                        <span className="text-sm text-warm" dir="ltr">
                          {"★".repeat(r.rating)}
                          <span className="text-line">
                            {"★".repeat(Math.max(0, 5 - r.rating))}
                          </span>
                        </span>
                      </div>
                      <p className="mt-3 text-sm leading-7 text-mute whitespace-pre-line">
                        {r.body}
                      </p>
                    </div>
                  ))}
                </div>
              )
            ) : questions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line/60 px-4 py-10 text-center">
                <p className="text-sm text-white/80">
                  {unansweredOnly
                    ? "پرسش بدون پاسخی نیست"
                    : "هنوز پرسشی ثبت نشده"}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {questions.map((q) => (
                  <div
                    key={q.id}
                    className="overflow-hidden rounded-[20px] border border-line/70 bg-panel/40"
                  >
                    <div className="space-y-3 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          {q.product && (
                            <button
                              type="button"
                              className="text-sm font-medium text-accent hover:underline"
                              onClick={() =>
                                openProductSocial(
                                  {
                                    id: q.product!.id,
                                    title: q.product!.title,
                                    slug: q.product!.slug,
                                  },
                                  "questions"
                                )
                              }
                            >
                              {q.product.title}
                            </button>
                          )}
                          <p className="mt-1 text-xs text-mute">
                            {q.user?.name || "کاربر"} ·{" "}
                            {new Date(q.createdAt).toLocaleString("fa-IR")}
                          </p>
                        </div>
                        {(q.answers || []).length === 0 ? (
                          <span className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-xs text-amber-200">
                            در انتظار پاسخ
                          </span>
                        ) : (
                          <span className="rounded-lg bg-accent/15 px-2.5 py-1 text-xs text-accent">
                            پاسخ داده شده
                          </span>
                        )}
                      </div>
                      <div className="rounded-xl bg-ink/35 px-3 py-3">
                        <p className="mb-1 text-[11px] font-medium text-warm">
                          پرسش
                        </p>
                        <p className="text-sm leading-7 text-white/90">
                          {q.body}
                        </p>
                      </div>

                      {(q.answers || []).length > 0 && (
                        <ul className="space-y-2">
                          {q.answers.map((a) => (
                            <li
                              key={a.id}
                              className="rounded-xl border-r-[3px] border-accent/50 bg-accent/[0.06] px-3 py-3"
                            >
                              <p className="text-xs text-accent">
                                پاسخ پشتیبانی
                                {a.admin?.username
                                  ? ` · ${a.admin.username}`
                                  : ""}{" "}
                                ·{" "}
                                {new Date(a.createdAt).toLocaleString("fa-IR")}
                              </p>
                              <p className="mt-1.5 text-sm leading-7 text-mute whitespace-pre-line">
                                {a.body}
                              </p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {can("qa:answer") && (
                      <div className="space-y-2 border-t border-line/50 bg-ink/25 p-4">
                        <label className="text-xs text-mute">پاسخ پشتیبانی</label>
                        <textarea
                          className="input-field min-h-[88px] w-full text-sm"
                          placeholder="پاسخ رسمی فروشگاه را بنویسید…"
                          value={answerDrafts[q.id] || ""}
                          onChange={(e) =>
                            setAnswerDrafts((d) => ({
                              ...d,
                              [q.id]: e.target.value,
                            }))
                          }
                        />
                        <div className="flex justify-end">
                          <button
                            type="button"
                            disabled={
                              busy || !(answerDrafts[q.id] || "").trim()
                            }
                            onClick={() => submitAdminAnswer(q.id)}
                            className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-ink disabled:opacity-50"
                          >
                            ثبت پاسخ
                          </button>
                        </div>
                      </div>
                    )}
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
            {can("vectors:manage") && (
              <button type="button" onClick={onReindex} disabled={busy} className="btn-ghost">
                بازسازی وکتور
              </button>
            )}
            {can("products:write") && (
              <button type="button" onClick={openCreate} className="rounded-2xl bg-accent px-4 py-2.5 text-sm font-semibold text-ink">
                کالای جدید
              </button>
            )}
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

        {formOpen && can("products:write") && (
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
              <label className="space-y-1.5 text-sm sm:col-span-2">
                <span className="text-mute">زیرعنوان (انگلیسی / مدل)</span>
                <input
                  className="input-field"
                  dir="ltr"
                  value={form.subtitle}
                  onChange={(e) =>
                    setForm({ ...form, subtitle: e.target.value })
                  }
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
              <label className="space-y-1.5 text-sm">
                <span className="text-mute">گارانتی</span>
                <input
                  className="input-field"
                  value={form.warranty}
                  onChange={(e) =>
                    setForm({ ...form, warranty: e.target.value })
                  }
                />
              </label>
              <label className="space-y-1.5 text-sm">
                <span className="text-mute">امتیاز (۰–۵)</span>
                <input
                  className="input-field"
                  dir="ltr"
                  value={form.rating}
                  onChange={(e) => setForm({ ...form, rating: e.target.value })}
                />
              </label>
              <label className="space-y-1.5 text-sm">
                <span className="text-mute">تعداد نظر</span>
                <input
                  className="input-field"
                  dir="ltr"
                  value={form.reviewCount}
                  onChange={(e) =>
                    setForm({ ...form, reviewCount: e.target.value })
                  }
                />
              </label>
              <label className="flex items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={form.inStock}
                  onChange={(e) =>
                    setForm({ ...form, inStock: e.target.checked })
                  }
                />
                <span>موجود در انبار</span>
              </label>
              <label className="flex items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={form.featured}
                  onChange={(e) =>
                    setForm({ ...form, featured: e.target.checked })
                  }
                />
                <span>پیشنهاد ویژه</span>
              </label>
              <label className="space-y-1.5 text-sm sm:col-span-2">
                <span className="text-mute">آدرس تصویر اصلی</span>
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
                <span className="text-mute">گالری (هر خط یک URL)</span>
                <textarea
                  className="input-field min-h-24"
                  dir="ltr"
                  value={form.imagesText}
                  onChange={(e) =>
                    setForm({ ...form, imagesText: e.target.value })
                  }
                />
              </label>
              <label className="space-y-1.5 text-sm sm:col-span-2">
                <span className="text-mute">ویژگی‌های برجسته (هر خط یکی)</span>
                <textarea
                  className="input-field min-h-24"
                  value={form.highlightsText}
                  onChange={(e) =>
                    setForm({ ...form, highlightsText: e.target.value })
                  }
                />
              </label>
              <label className="space-y-1.5 text-sm sm:col-span-2">
                <span className="text-mute">توضیح کوتاه</span>
                <textarea
                  className="input-field min-h-24"
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                />
              </label>
              <label className="space-y-1.5 text-sm sm:col-span-2">
                <span className="text-mute">معرفی کامل (PDP)</span>
                <textarea
                  className="input-field min-h-36"
                  value={form.longDescription}
                  onChange={(e) =>
                    setForm({ ...form, longDescription: e.target.value })
                  }
                />
              </label>

              <div className="space-y-3 sm:col-span-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-mute">رنگ‌ها و قیمت هر رنگ</span>
                  <button
                    type="button"
                    className="btn-ghost px-3 py-1.5 text-xs"
                    onClick={() =>
                      setForm({
                        ...form,
                        variants: [
                          ...form.variants,
                          {
                            ...emptyVariant(),
                            price: form.price || "",
                          },
                        ],
                      })
                    }
                  >
                    + افزودن رنگ
                  </button>
                </div>
                {form.variants.length === 0 && (
                  <p className="text-xs text-mute">
                    اگر رنگی اضافه نکنید، فقط قیمت پایه کالا استفاده می‌شود.
                  </p>
                )}
                <div className="space-y-3">
                  {form.variants.map((v, idx) => (
                    <div
                      key={idx}
                      className="grid gap-2 rounded-2xl border border-line/60 p-3 sm:grid-cols-6"
                    >
                      <label className="space-y-1 text-xs sm:col-span-2">
                        <span className="text-mute">نام رنگ</span>
                        <input
                          className="input-field"
                          value={v.name}
                          onChange={(e) => {
                            const variants = [...form.variants];
                            variants[idx] = { ...v, name: e.target.value };
                            setForm({ ...form, variants });
                          }}
                          placeholder="مشکی"
                        />
                      </label>
                      <label className="space-y-1 text-xs">
                        <span className="text-mute">کد رنگ</span>
                        <input
                          className="input-field"
                          dir="ltr"
                          type="color"
                          value={v.hex || "#64748b"}
                          onChange={(e) => {
                            const variants = [...form.variants];
                            variants[idx] = { ...v, hex: e.target.value };
                            setForm({ ...form, variants });
                          }}
                        />
                      </label>
                      <label className="space-y-1 text-xs">
                        <span className="text-mute">قیمت</span>
                        <input
                          className="input-field"
                          dir="ltr"
                          inputMode="numeric"
                          value={v.price}
                          onChange={(e) => {
                            const variants = [...form.variants];
                            variants[idx] = { ...v, price: e.target.value };
                            setForm({ ...form, variants });
                          }}
                        />
                      </label>
                      <label className="flex items-end gap-2 pb-3 text-xs">
                        <input
                          type="checkbox"
                          checked={v.inStock}
                          onChange={(e) => {
                            const variants = [...form.variants];
                            variants[idx] = {
                              ...v,
                              inStock: e.target.checked,
                            };
                            setForm({ ...form, variants });
                          }}
                        />
                        موجود
                      </label>
                      <div className="flex items-end justify-end pb-2">
                        <button
                          type="button"
                          className="text-xs text-red-300 hover:underline"
                          onClick={() =>
                            setForm({
                              ...form,
                              variants: form.variants.filter((_, i) => i !== idx),
                            })
                          }
                        >
                          حذف
                        </button>
                      </div>
                      <label className="space-y-1 text-xs sm:col-span-6">
                        <span className="text-mute">
                          تصویر اختصاصی رنگ (اختیاری)
                        </span>
                        <input
                          className="input-field"
                          dir="ltr"
                          value={v.imageUrl}
                          onChange={(e) => {
                            const variants = [...form.variants];
                            variants[idx] = {
                              ...v,
                              imageUrl: e.target.value,
                            };
                            setForm({ ...form, variants });
                          }}
                          placeholder="https://..."
                        />
                      </label>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <button type="submit" disabled={busy} className="btn-primary max-w-xs">
                {busy ? "در حال ذخیره…" : "ذخیره"}
              </button>
              {editingId && can("products:delete") && (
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
                        <div className="flex flex-wrap gap-2">
                          {can("products:write") && (
                            <button
                              type="button"
                              className="text-accent hover:underline"
                              onClick={() => openEdit(p)}
                            >
                              ویرایش
                            </button>
                          )}
                          {(can("qa:read") || can("reviews:read")) && (
                            <button
                              type="button"
                              className="text-warm hover:underline"
                              onClick={() =>
                                openProductSocial(
                                  { id: p.id, title: p.title, slug: p.slug },
                                  "questions"
                                )
                              }
                            >
                              نظرات / پرسش‌ها
                            </button>
                          )}
                          {can("products:delete") && (
                            <button
                              type="button"
                              className="text-red-300 hover:underline"
                              onClick={() => onDelete(p)}
                            >
                              حذف
                            </button>
                          )}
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

      {socialPanel && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center sm:p-6">
          <div
            className="absolute inset-0"
            onClick={() => setSocialPanel(null)}
            aria-hidden
          />
          <div className="relative z-10 flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-[24px] border border-line/70 bg-ink shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-line/60 px-5 py-4">
              <div className="min-w-0">
                <p className="text-xs text-accent">نظرات و پرسش‌های کالا</p>
                <h2 className="mt-1 font-display text-lg font-semibold truncate">
                  {socialPanel.title}
                </h2>
                <a
                  href={`/product/${socialPanel.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-block text-xs text-mute hover:text-accent"
                >
                  مشاهده صفحه محصول
                </a>
              </div>
              <button
                type="button"
                className="btn-ghost py-2"
                onClick={() => setSocialPanel(null)}
              >
                بستن
              </button>
            </div>

            <div className="flex gap-2 border-b border-line/50 px-5 py-3">
              <button
                type="button"
                onClick={() => setPanelTab("questions")}
                className={`rounded-xl px-3 py-1.5 text-sm ${
                  panelTab === "questions"
                    ? "bg-accent font-semibold text-ink"
                    : "text-mute hover:text-white"
                }`}
              >
                پرسش‌ها ({panelCounts.questions})
                {panelCounts.unanswered > 0
                  ? ` · ${panelCounts.unanswered} بدون پاسخ`
                  : ""}
              </button>
              <button
                type="button"
                onClick={() => setPanelTab("reviews")}
                className={`rounded-xl px-3 py-1.5 text-sm ${
                  panelTab === "reviews"
                    ? "bg-accent font-semibold text-ink"
                    : "text-mute hover:text-white"
                }`}
              >
                دیدگاه‌ها ({panelCounts.reviews})
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4">
              {panelLoading ? (
                <p className="text-sm text-mute">در حال بارگذاری…</p>
              ) : panelTab === "reviews" ? (
                panelReviews.length === 0 ? (
                  <p className="py-8 text-center text-sm text-mute">
                    دیدگاهی برای این کالا نیست.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {panelReviews.map((r) => (
                      <li
                        key={r.id}
                        className="rounded-2xl border border-line/60 bg-panel/40 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-medium">
                            {r.user?.name || "کاربر"}
                          </p>
                          <span className="text-sm text-warm" dir="ltr">
                            {"★".repeat(r.rating)}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-mute">
                          {new Date(r.createdAt).toLocaleString("fa-IR")}
                        </p>
                        <p className="mt-3 text-sm leading-7 text-mute whitespace-pre-line">
                          {r.body}
                        </p>
                      </li>
                    ))}
                  </ul>
                )
              ) : panelQuestions.length === 0 ? (
                <p className="py-8 text-center text-sm text-mute">
                  پرسشی برای این کالا نیست.
                </p>
              ) : (
                <div className="space-y-3">
                  {panelQuestions.map((q) => (
                    <div
                      key={q.id}
                      className="overflow-hidden rounded-2xl border border-line/60 bg-panel/40"
                    >
                      <div className="space-y-2 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs text-mute">
                            {q.user?.name || "کاربر"} ·{" "}
                            {new Date(q.createdAt).toLocaleString("fa-IR")}
                          </p>
                          {(q.answers || []).length === 0 ? (
                            <span className="rounded-lg bg-amber-500/15 px-2 py-0.5 text-[11px] text-amber-200">
                              در انتظار پاسخ
                            </span>
                          ) : (
                            <span className="rounded-lg bg-accent/15 px-2 py-0.5 text-[11px] text-accent">
                              پاسخ داده شده
                            </span>
                          )}
                        </div>
                        <p className="text-sm leading-7 text-white/90">
                          {q.body}
                        </p>
                        {(q.answers || []).map((a) => (
                          <div
                            key={a.id}
                            className="rounded-xl border-r-[3px] border-accent/50 bg-accent/[0.06] px-3 py-2"
                          >
                            <p className="text-xs text-accent">
                              پاسخ پشتیبانی
                              {a.admin?.username
                                ? ` · ${a.admin.username}`
                                : ""}
                            </p>
                            <p className="mt-1 text-sm leading-7 text-mute whitespace-pre-line">
                              {a.body}
                            </p>
                          </div>
                        ))}
                      </div>
                      {can("qa:answer") && (
                        <div className="space-y-2 border-t border-line/50 bg-ink/30 p-4">
                          <textarea
                            className="input-field min-h-[72px] text-sm"
                            placeholder="پاسخ پشتیبانی…"
                            value={answerDrafts[q.id] || ""}
                            onChange={(e) =>
                              setAnswerDrafts((d) => ({
                                ...d,
                                [q.id]: e.target.value,
                              }))
                            }
                          />
                          <div className="flex justify-end">
                            <button
                              type="button"
                              disabled={
                                busy || !(answerDrafts[q.id] || "").trim()
                              }
                              onClick={() => submitAdminAnswer(q.id)}
                              className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-ink disabled:opacity-50"
                            >
                              ثبت پاسخ
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
