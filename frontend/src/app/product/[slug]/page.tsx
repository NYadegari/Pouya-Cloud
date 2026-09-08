"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { cart } from "@/lib/cart";
import { recentAffinity } from "@/lib/recentSearches";
import { formatPrice, type Product, type ColorVariant } from "@/lib/format";
import { useAutoRefresh } from "@/lib/useAutoRefresh";
import { AppShell } from "@/components/AppShell";

function Stars({
  rating,
  size = "sm",
}: {
  rating: number;
  size?: "sm" | "md" | "lg";
}) {
  const full = Math.round(rating);
  const sizeClass =
    size === "lg" ? "text-xl" : size === "md" ? "text-base" : "text-sm";
  return (
    <span
      className={`inline-flex items-center gap-0.5 ${sizeClass}`}
      aria-label={`${rating} از ۵`}
    >
      {[1, 2, 3, 4, 5].map((i) => (
        <span
          key={i}
          className={full >= i ? "text-warm" : "text-line"}
          aria-hidden
        >
          ★
        </span>
      ))}
    </span>
  );
}

function AvatarMark({
  name,
  tone = "neutral",
}: {
  name: string;
  tone?: "neutral" | "accent" | "warm";
}) {
  const initial = (name || "ک").trim().charAt(0);
  const toneClass =
    tone === "accent"
      ? "border-accent/35 bg-accent/15 text-accent"
      : tone === "warm"
        ? "border-warm/35 bg-warm/10 text-warm"
        : "border-line/70 bg-white/5 text-fg/80";
  return (
    <span
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-sm font-semibold ${toneClass}`}
      aria-hidden
    >
      {initial}
    </span>
  );
}

function RatingPicker({
  value,
  onChange,
}: {
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="flex items-center gap-1" role="radiogroup" aria-label="امتیاز">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          onClick={() => onChange(n)}
          className={`text-2xl transition hover:scale-110 ${
            value >= n ? "text-warm" : "text-line hover:text-warm/50"
          }`}
        >
          ★
        </button>
      ))}
      <span className="mr-2 text-xs text-mute">
        {value} از ۵
      </span>
    </div>
  );
}

function ProductMiniCard({ p }: { p: Product }) {
  return (
    <Link
      href={`/product/${p.slug}`}
      className="group min-w-[160px] max-w-[180px] shrink-0 snap-start overflow-hidden rounded-2xl border border-line/60 bg-panel/40 transition hover:border-accent/40"
    >
      <div className="aspect-square bg-ink">
        {p.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={p.imageUrl}
            alt={p.title}
            className="h-full w-full object-cover transition group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-mute">P</div>
        )}
      </div>
      <div className="space-y-1 p-3">
        <p className="line-clamp-2 text-xs leading-5 text-fg/90">{p.title}</p>
        <p className="text-sm font-semibold" dir="ltr">
          {formatPrice(p.price, p.currency)}
        </p>
      </div>
    </Link>
  );
}

export default function ProductPage() {
  const params = useParams();
  const router = useRouter();
  const slug = String(params.slug || "");
  const [product, setProduct] = useState<Product | null>(null);
  const [similar, setSimilar] = useState<Product[]>([]);
  const [alternatives, setAlternatives] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [activeImage, setActiveImage] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(
    null
  );
  const [detailTab, setDetailTab] = useState<
    "intro" | "expert" | "specs" | "reviews" | "qa"
  >("intro");
  const [introExpanded, setIntroExpanded] = useState(false);
  const [expertExpanded, setExpertExpanded] = useState(false);
  const [reviews, setReviews] = useState<
    Array<{
      id: string;
      rating: number;
      body: string;
      createdAt: string;
      user: { id: string; name: string };
    }>
  >([]);
  const [questions, setQuestions] = useState<
    Array<{
      id: string;
      body: string;
      createdAt: string;
      user: { id: string; name: string };
      answers: Array<{
        id: string;
        body: string;
        createdAt: string;
        user: { id: string; name: string };
      }>;
    }>
  >([]);
  const [authed, setAuthed] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewBody, setReviewBody] = useState("");
  const [questionBody, setQuestionBody] = useState("");
  const [socialBusy, setSocialBusy] = useState(false);

  useEffect(() => {
    if (!slug) return;
    (async () => {
      setLoading(true);
      setActiveImage(0);
      setSelectedVariantId(null);
      setReviews([]);
      setQuestions([]);
      try {
        const data = await api.product(slug);
        setProduct(data.product);
        setSimilar(data.similar || []);
        setAlternatives(data.alternatives || []);
        const variants = data.product?.colorVariants || [];
        if (variants.length) {
          const firstAvailable =
            variants.find((v: ColorVariant) => v.inStock) || variants[0];
          setSelectedVariantId(firstAvailable.id);
        }
        if (data.product?.id) {
          recentAffinity.rememberView({
            productId: data.product.id,
            slug: data.product.slug,
            title: data.product.title,
            category: data.product.category,
            brand: data.product.brand,
          });
        }
        const key = data.product?.slug || slug;
        const [rev, qna, me] = await Promise.all([
          api.productReviews(key).catch(() => null),
          api.productQuestions(key).catch(() => null),
          api.me().catch(() => null),
        ]);
        if (rev?.reviews) setReviews(rev.reviews);
        if (rev?.rating != null && data.product) {
          setProduct({
            ...data.product,
            rating: rev.rating,
            reviewCount: rev.reviewCount ?? data.product.reviewCount,
          });
        }
        if (qna?.questions) setQuestions(qna.questions);
        setAuthed(Boolean(me?.authenticated));
        await api.track("product_viewed", {
          slug,
          productId: data.product?.id,
          category: data.product?.category,
          brand: data.product?.brand,
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : "محصول پیدا نشد");
      } finally {
        setLoading(false);
      }
    })();
  }, [slug]);

  const refreshSocial = useCallback(async () => {
    const key = product?.slug || slug;
    if (!key) return;
    const [rev, qna] = await Promise.all([
      api.productReviews(key).catch(() => null),
      api.productQuestions(key).catch(() => null),
    ]);
    if (rev?.reviews) setReviews(rev.reviews);
    if (rev?.rating != null) {
      setProduct((prev) =>
        prev
          ? {
              ...prev,
              rating: rev.rating,
              reviewCount: rev.reviewCount ?? prev.reviewCount,
            }
          : prev
      );
    }
    if (qna?.questions) setQuestions(qna.questions);
  }, [product?.slug, slug]);

  useAutoRefresh(refreshSocial, {
    enabled: Boolean(product?.id || slug),
    intervalMs: 6000,
  });

  const variants = product?.colorVariants || [];
  const selectedVariant =
    variants.find((v) => v.id === selectedVariantId) || null;

  const displayPrice = selectedVariant?.price ?? product?.price ?? 0;
  const displayInStock = selectedVariant
    ? selectedVariant.inStock
    : Boolean(product?.inStock);

  const images = useMemo(() => {
    if (!product) return [];
    const list = product.images?.length
      ? [...product.images]
      : product.imageUrl
        ? [product.imageUrl]
        : [];
    if (selectedVariant?.imageUrl) {
      const vImg = selectedVariant.imageUrl;
      return [vImg, ...list.filter((u) => u !== vImg)];
    }
    return list.filter(Boolean);
  }, [product, selectedVariant]);

  function addToCart() {
    if (!product) return;
    if (product.source !== "owned" || !displayInStock) {
      setError("فقط کالاهای خودیِ موجود را می‌توان به سبد اضافه کرد.");
      return;
    }
    cart.add({
      productId: product.id,
      slug: product.slug,
      title: product.title,
      price: displayPrice,
      currency: product.currency,
      source: product.source,
      inStock: displayInStock,
      category: product.category,
      brand: product.brand,
      variantId: selectedVariant?.id || null,
      colorName: selectedVariant?.name || null,
      colorHex: selectedVariant?.hex || null,
    });
    setInfo(
      selectedVariant
        ? `رنگ «${selectedVariant.name}» به سبد اضافه شد.`
        : "به سبد اضافه شد."
    );
    setError(null);
    recentAffinity.rememberCart({
      productId: product.id,
      slug: product.slug,
      title: product.title,
      category: product.category,
      brand: product.brand,
    });
    api
      .track("add_to_cart", {
        productId: product.id,
        category: product.category,
        brand: product.brand,
        variantId: selectedVariant?.id,
        colorName: selectedVariant?.name,
      })
      .catch(() => {});
  }

  async function createAlert() {
    if (!product) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.createAlertDraft({
        title: `زیر قیمت ${product.title}`,
        criteria: {
          productId: product.id,
          slug: product.slug,
          maxPrice: displayPrice,
          category: product.category,
        },
      });
      setInfo(
        res.softGate?.message ||
          "هشدار به‌صورت پیش‌نویس ذخیره شد. برای فعال‌سازی اعلان وارد حساب شوید."
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "ساخت هشدار ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

  async function submitReview() {
    if (!product) return;
    if (!authed) {
      router.push(`/auth?next=/product/${product.slug}`);
      return;
    }
    setSocialBusy(true);
    setError(null);
    try {
      const res = await api.postProductReview(product.slug, {
        rating: reviewRating,
        body: reviewBody.trim(),
      });
      setReviews((prev) => {
        const next = prev.filter((r) => r.id !== res.review.id);
        return [res.review, ...next];
      });
      setProduct((p) =>
        p
          ? {
              ...p,
              rating: res.rating ?? p.rating,
              reviewCount: res.reviewCount ?? p.reviewCount,
            }
          : p
      );
      setReviewBody("");
      setInfo(res.updated ? "دیدگاه شما به‌روز شد." : "دیدگاه ثبت شد.");
      setDetailTab("reviews");
    } catch (e) {
      setError(e instanceof Error ? e.message : "ثبت دیدگاه ناموفق بود");
    } finally {
      setSocialBusy(false);
    }
  }

  async function submitQuestion() {
    if (!product) return;
    if (!authed) {
      router.push(`/auth?next=/product/${product.slug}`);
      return;
    }
    setSocialBusy(true);
    setError(null);
    try {
      const res = await api.postProductQuestion(product.slug, {
        body: questionBody.trim(),
      });
      setQuestions((prev) => [res.question, ...prev]);
      setQuestionBody("");
      setInfo("پرسش شما ثبت شد. پشتیبانی به‌زودی پاسخ می‌دهد.");
      setDetailTab("qa");
    } catch (e) {
      setError(e instanceof Error ? e.message : "ثبت پرسش ناموفق بود");
    } finally {
      setSocialBusy(false);
    }
  }

  function formatDate(iso: string) {
    try {
      return new Intl.DateTimeFormat("fa-IR", {
        year: "numeric",
        month: "short",
        day: "numeric",
      }).format(new Date(iso));
    } catch {
      return "";
    }
  }

  const ratingBreakdown = useMemo(() => {
    const counts = [0, 0, 0, 0, 0];
    for (const r of reviews) {
      const idx = Math.min(5, Math.max(1, Math.round(r.rating))) - 1;
      counts[idx] += 1;
    }
    const total = reviews.length || 1;
    return [5, 4, 3, 2, 1].map((stars) => ({
      stars,
      count: counts[stars - 1],
      pct: Math.round((counts[stars - 1] / total) * 100),
    }));
  }, [reviews]);

  const answeredCount = useMemo(
    () => questions.filter((q) => (q.answers || []).length > 0).length,
    [questions]
  );

  const canBuy = product && product.source === "owned" && displayInStock;
  const showFallbacks =
    product &&
    (!displayInStock || product.source !== "owned") &&
    alternatives.length > 0;

  return (
    <AppShell active="shop" wide>
        {loading && <p className="text-sm text-mute">در حال بارگذاری…</p>}
        {error && (
          <p className="mb-4 rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </p>
        )}
        {info && (
          <p className="mb-4 rounded-2xl border border-accent/25 bg-accent/5 px-4 py-3 text-sm text-accent">
            {info}
          </p>
        )}

        {!loading && product && (
          <div className="animate-in space-y-10">
            {/* Breadcrumb */}
            <nav className="flex flex-wrap items-center gap-2 text-xs text-mute">
              <Link href="/" className="hover:text-fg">
                خانه
              </Link>
              <span>/</span>
              <Link href="/shop" className="hover:text-fg">
                فروشگاه
              </Link>
              {product.category && (
                <>
                  <span>/</span>
                  <Link
                    href={`/shop?category=${encodeURIComponent(product.category)}`}
                    className="hover:text-fg"
                  >
                    {product.categoryLabel || product.category}
                  </Link>
                </>
              )}
              <span>/</span>
              <span className="line-clamp-1 text-fg/70">{product.title}</span>
            </nav>

            {/* Hero: gallery + buy box */}
            <div className="grid gap-8 lg:grid-cols-[1.15fr_0.85fr]">
              {/* Gallery */}
              <div className="space-y-3">
                <div
                  className={`relative overflow-hidden rounded-[24px] border border-line/70 bg-ink ${
                    zoom ? "cursor-zoom-out" : "cursor-zoom-in"
                  }`}
                  onClick={() => setZoom((z) => !z)}
                >
                  {images[activeImage] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={images[activeImage]}
                      alt={product.title}
                      className={`mx-auto max-h-[480px] w-full object-contain transition duration-300 ${
                        zoom ? "scale-150 origin-center" : "scale-100"
                      }`}
                    />
                  ) : (
                    <div className="flex min-h-[320px] items-end bg-gradient-to-br from-accent/20 via-panel to-ink p-8">
                      <p className="font-display text-5xl font-semibold text-white/15">
                        P
                      </p>
                    </div>
                  )}
                  <div className="absolute inset-x-0 top-0 flex flex-wrap gap-2 p-3">
                    {product.source === "owned" ? (
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium backdrop-blur-md ${
                          displayInStock
                            ? "bg-accent/25 text-accent"
                            : "bg-red-500/30 text-red-200"
                        }`}
                      >
                        {displayInStock ? "موجود در انبار" : "ناموجود"}
                      </span>
                    ) : (
                      <>
                        <span className="rounded-full bg-black/50 px-3 py-1 text-xs font-medium text-mute backdrop-blur-md">
                          پیشنهاد بیرونی
                        </span>
                        <span
                          className={`rounded-full px-3 py-1 text-xs backdrop-blur-md ${
                            displayInStock
                              ? "bg-black/45 text-mute"
                              : "bg-red-500/30 text-red-200"
                          }`}
                        >
                          {displayInStock ? "موجود در انبار" : "ناموجود"}
                        </span>
                      </>
                    )}
                    {product.featured && (
                      <span className="rounded-full bg-warm/20 px-3 py-1 text-xs text-warm backdrop-blur-md">
                        پیشنهاد ویژه
                      </span>
                    )}
                  </div>
                </div>
                {images.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {images.map((src, i) => (
                      <button
                        key={src + i}
                        type="button"
                        onClick={() => {
                          setActiveImage(i);
                          setZoom(false);
                        }}
                        className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border transition ${
                          i === activeImage
                            ? "border-accent"
                            : "border-line/60 opacity-70 hover:opacity-100"
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={src}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Buy box */}
              <div className="space-y-5 lg:sticky lg:top-24 lg:self-start">
                {product.brand && (
                  <p className="text-sm text-accent/90">{product.brand}</p>
                )}
                {product.seller?.name && (
                  <p className="text-sm text-mute">
                    فروشنده:{" "}
                    <span className="font-medium text-warm">
                      {product.seller.name}
                    </span>
                  </p>
                )}
                <div>
                  <h1 className="font-display text-2xl font-semibold leading-snug tracking-tight sm:text-3xl">
                    {product.title}
                  </h1>
                  {product.subtitle && (
                    <p className="mt-2 text-sm text-mute" dir="ltr">
                      {product.subtitle}
                    </p>
                  )}
                </div>

                {(product.rating || 0) > 0 && (
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <Stars rating={product.rating || 0} />
                    <span className="text-mute" dir="ltr">
                      {(product.rating || 0).toFixed(1)}
                    </span>
                    <span className="text-mute">
                      از{" "}
                      {new Intl.NumberFormat("fa-IR").format(
                        product.reviewCount || 0
                      )}{" "}
                      نظر
                    </span>
                  </div>
                )}

                {product.highlights && product.highlights.length > 0 && (
                  <ul className="space-y-2 border-y border-line/50 py-4 text-sm text-mute">
                    {product.highlights.map((h) => (
                      <li key={h} className="flex gap-2">
                        <span className="text-accent">•</span>
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="rounded-2xl border border-line/70 bg-panel/50 p-5">
                  {variants.length > 0 && (
                    <div className="mb-5 space-y-3">
                      <p className="text-sm text-mute">
                        رنگ:{" "}
                        <span className="text-fg">
                          {selectedVariant?.name || "انتخاب کنید"}
                        </span>
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {variants.map((v) => {
                          const active = v.id === selectedVariantId;
                          return (
                            <button
                              key={v.id}
                              type="button"
                              title={`${v.name} — ${formatPrice(v.price, product.currency)}`}
                              onClick={() => {
                                setSelectedVariantId(v.id);
                                setActiveImage(0);
                                setZoom(false);
                              }}
                              className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition ${
                                active
                                  ? "border-accent bg-accent/10 text-fg"
                                  : "border-line/70 text-mute hover:border-accent/40 hover:text-fg"
                              } ${!v.inStock ? "opacity-50" : ""}`}
                            >
                              <span
                                className="h-4 w-4 rounded-full border border-white/20"
                                style={{ backgroundColor: v.hex || "#64748b" }}
                              />
                              {v.name}
                              {!v.inStock && (
                                <span className="text-[10px]">ناموجود</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <p className="text-2xl font-semibold sm:text-3xl" dir="ltr">
                    {formatPrice(displayPrice, product.currency)}
                  </p>
                  {variants.length > 1 && selectedVariant && (
                    <p className="mt-1 text-xs text-mute">
                      قیمت برای رنگ «{selectedVariant.name}»
                    </p>
                  )}
                  {product.warranty && (
                    <p className="mt-3 text-sm text-mute">
                      گارانتی: {product.warranty}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-mute">
                    فروشنده:{" "}
                    {product.source === "owned"
                      ? "پویا کلود"
                      : "پیشنهاد از منابع بیرونی"}
                  </p>

                  <div className="mt-5 flex flex-col gap-3">
                    {canBuy ? (
                      <>
                        <button onClick={addToCart} className="btn-primary">
                          افزودن به سبد
                        </button>
                        <button
                          onClick={() => {
                            addToCart();
                            router.push("/cart");
                          }}
                          className="btn-ghost w-full text-center"
                        >
                          خرید سریع
                        </button>
                      </>
                    ) : (
                      <p className="rounded-xl border border-line px-4 py-3 text-sm text-mute">
                        {product.source !== "owned"
                          ? "این پیشنهاد بیرونی است و مستقیم از پویا کلود سفارش داده نمی‌شود."
                          : selectedVariant && !selectedVariant.inStock
                            ? "این رنگ فعلاً ناموجود است — رنگ دیگری را انتخاب کنید."
                            : "این کالا فعلاً ناموجود است — گزینه‌های جایگزین را پایین ببینید."}
                      </p>
                    )}
                    <button
                      disabled={busy}
                      onClick={createAlert}
                      className="btn-ghost w-full"
                    >
                      اطلاع‌رسانی کاهش قیمت
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center text-[11px] text-mute">
                  <div className="rounded-xl border border-line/50 px-2 py-3">
                    امکان بازگشت
                  </div>
                  <div className="rounded-xl border border-line/50 px-2 py-3">
                    اصالت کالا
                  </div>
                  <div className="rounded-xl border border-line/50 px-2 py-3">
                    پشتیبانی
                  </div>
                </div>
              </div>
            </div>

            {/* Digikala-style tabs + sticky summary */}
            <section className="border-t border-line/50 pt-8">
              <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
                {/* Main content (RTL: right side) */}
                <div className="min-w-0">
                  <div className="sticky top-16 z-20 -mx-1 mb-6 overflow-x-auto border-b border-line/60 bg-ink/90 px-1 backdrop-blur-md">
                    <div className="flex min-w-max gap-1">
                      {(
                        [
                          ["intro", "معرفی"],
                          ["expert", "بررسی تخصصی"],
                          ["specs", "مشخصات"],
                          ["reviews", "دیدگاه‌ها"],
                          ["qa", "پرسش و پاسخ"],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            setDetailTab(id);
                            document
                              .getElementById(`pdp-${id}`)
                              ?.scrollIntoView({
                                behavior: "smooth",
                                block: "start",
                              });
                          }}
                          className={`relative px-4 py-3 text-sm transition ${
                            detailTab === id
                              ? "font-medium text-fg"
                              : "text-mute hover:text-fg"
                          }`}
                        >
                          {label}
                          {detailTab === id && (
                            <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-accent" />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-10">
                    {/* Intro */}
                    <div id="pdp-intro" className="scroll-mt-28 space-y-3">
                      <h2 className="border-b border-accent/40 pb-2 font-display text-lg font-semibold text-fg">
                        معرفی
                      </h2>
                      <div
                        className={`relative text-sm leading-8 text-mute whitespace-pre-line ${
                          introExpanded ? "" : "max-h-40 overflow-hidden"
                        }`}
                      >
                        {product.longDescription || product.description}
                        {!introExpanded && (
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-ink to-transparent" />
                        )}
                      </div>
                      <button
                        type="button"
                        className="text-sm text-accent hover:underline"
                        onClick={() => setIntroExpanded((v) => !v)}
                      >
                        {introExpanded ? "بستن" : "بیشتر"}
                      </button>
                    </div>

                    {/* Expert */}
                    <div id="pdp-expert" className="scroll-mt-28 space-y-3">
                      <h2 className="border-b border-accent/40 pb-2 font-display text-lg font-semibold text-fg">
                        بررسی تخصصی
                      </h2>
                      <h3 className="text-sm font-medium text-fg/90">
                        {product.title}
                      </h3>
                      <div
                        className={`relative text-sm leading-8 text-mute whitespace-pre-line ${
                          expertExpanded ? "" : "max-h-48 overflow-hidden"
                        }`}
                      >
                        {product.expertReview || product.description}
                        {!expertExpanded && (
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-ink to-transparent" />
                        )}
                      </div>
                      <button
                        type="button"
                        className="text-sm text-accent hover:underline"
                        onClick={() => setExpertExpanded((v) => !v)}
                      >
                        {expertExpanded ? "بستن" : "مشاهده بیشتر"}
                      </button>
                    </div>

                    {/* Specs */}
                    <div id="pdp-specs" className="scroll-mt-28 space-y-4">
                      <h2 className="border-b border-accent/40 pb-2 font-display text-lg font-semibold text-fg">
                        مشخصات
                      </h2>
                      {product.specs?.groups && product.specs.groups.length > 0 ? (
                        <div className="space-y-6">
                          {product.specs.groups.map((group) => (
                            <div key={group.title}>
                              <h3 className="mb-2 text-sm font-medium text-accent">
                                {group.title}
                              </h3>
                              <div className="overflow-hidden rounded-2xl border border-line/60">
                                <table className="w-full text-sm">
                                  <tbody>
                                    {group.items.map((row, idx) => (
                                      <tr
                                        key={row.key + idx}
                                        className={
                                          idx % 2 === 0
                                            ? "bg-panel/40"
                                            : "bg-transparent"
                                        }
                                      >
                                        <th className="w-[38%] px-4 py-3 text-right font-normal text-mute">
                                          {row.key}
                                        </th>
                                        <td className="px-4 py-3 text-fg/90">
                                          {row.value}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-mute">مشخصاتی ثبت نشده است.</p>
                      )}
                    </div>

                    {/* Reviews */}
                    <div id="pdp-reviews" className="scroll-mt-28 space-y-5">
                      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-accent/40 pb-2">
                        <h2 className="font-display text-lg font-semibold text-fg">
                          دیدگاه‌ها
                        </h2>
                        <p className="text-xs text-mute">
                          {new Intl.NumberFormat("fa-IR").format(
                            product.reviewCount || reviews.length || 0
                          )}{" "}
                          دیدگاه
                        </p>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-[160px_1fr]">
                        <div className="flex flex-col items-center justify-center rounded-2xl border border-line/60 bg-gradient-to-b from-panel/70 to-ink/40 px-4 py-5 text-center">
                          <p
                            className="font-display text-4xl font-semibold tracking-tight text-fg"
                            dir="ltr"
                          >
                            {(product.rating || 0).toFixed(1)}
                          </p>
                          <div className="mt-2">
                            <Stars rating={product.rating || 0} size="md" />
                          </div>
                          <p className="mt-2 text-xs text-mute">از ۵ امتیاز</p>
                        </div>
                        <div className="space-y-2 rounded-2xl border border-line/60 bg-panel/20 px-4 py-4">
                          {ratingBreakdown.map((row) => (
                            <div
                              key={row.stars}
                              className="flex items-center gap-3 text-xs"
                            >
                              <span className="w-10 shrink-0 text-mute" dir="ltr">
                                {row.stars} ★
                              </span>
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line/80">
                                <div
                                  className="h-full rounded-full bg-warm/80 transition-all"
                                  style={{
                                    width: `${reviews.length ? row.pct : 0}%`,
                                  }}
                                />
                              </div>
                              <span className="w-6 text-left text-mute" dir="ltr">
                                {row.count}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-4 rounded-2xl border border-line/60 bg-panel/25 p-4 sm:p-5">
                        <div>
                          <p className="text-sm font-medium text-fg">
                            دیدگاه خود را بنویسید
                          </p>
                          <p className="mt-1 text-xs text-mute">
                            تجربهٔ واقعی شما به خرید دیگران کمک می‌کند.
                          </p>
                        </div>
                        {!authed ? (
                          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-line/70 bg-ink/30 px-4 py-3">
                            <p className="text-sm text-mute">
                              برای ثبت دیدگاه وارد حساب شوید.
                            </p>
                            <Link
                              href={`/auth?next=/product/${product.slug}`}
                              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-fg"
                            >
                              ورود / ثبت‌نام
                            </Link>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            <div>
                              <p className="mb-2 text-xs text-mute">امتیاز شما</p>
                              <RatingPicker
                                value={reviewRating}
                                onChange={setReviewRating}
                              />
                            </div>
                            <textarea
                              className="input-field min-h-28 resize-y"
                              placeholder="نقاط قوت، ضعف یا تجربهٔ استفاده را بنویسید…"
                              value={reviewBody}
                              onChange={(e) => setReviewBody(e.target.value)}
                              maxLength={2000}
                            />
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <span className="text-xs text-mute">
                                حداقل ۳ کاراکتر
                              </span>
                              <button
                                type="button"
                                disabled={
                                  socialBusy || reviewBody.trim().length < 3
                                }
                                onClick={submitReview}
                                className="btn-primary w-auto px-6"
                              >
                                {socialBusy ? "در حال ارسال…" : "ارسال دیدگاه"}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {reviews.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-line/60 px-4 py-10 text-center">
                          <p className="text-sm text-fg/80">
                            هنوز دیدگاهی ثبت نشده
                          </p>
                          <p className="mt-1 text-xs text-mute">
                            اولین نفری باشید که تجربهٔ خود را می‌نویسد.
                          </p>
                        </div>
                      ) : (
                        <ul className="divide-y divide-line/50 overflow-hidden rounded-2xl border border-line/60 bg-panel/15">
                          {reviews.map((r) => (
                            <li key={r.id} className="px-4 py-4 sm:px-5">
                              <div className="flex gap-3">
                                <AvatarMark name={r.user?.name || "کاربر"} />
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                      <p className="text-sm font-medium text-fg/90">
                                        {r.user?.name || "کاربر"}
                                      </p>
                                      <div className="mt-1">
                                        <Stars rating={r.rating} />
                                      </div>
                                    </div>
                                    <time className="text-xs text-mute">
                                      {formatDate(r.createdAt)}
                                    </time>
                                  </div>
                                  <p className="mt-3 text-sm leading-7 text-mute whitespace-pre-line">
                                    {r.body}
                                  </p>
                                </div>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {/* Q&A */}
                    <div id="pdp-qa" className="scroll-mt-28 space-y-5">
                      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-accent/40 pb-2">
                        <h2 className="font-display text-lg font-semibold text-fg">
                          پرسش و پاسخ
                        </h2>
                        <p className="text-xs text-mute">
                          {new Intl.NumberFormat("fa-IR").format(questions.length)}{" "}
                          پرسش
                          {questions.length > 0
                            ? ` · ${new Intl.NumberFormat("fa-IR").format(answeredCount)} پاسخ‌داده‌شده`
                            : ""}
                        </p>
                      </div>

                      <div className="space-y-3 rounded-2xl border border-line/60 bg-panel/25 p-4 sm:p-5">
                        <div>
                          <p className="text-sm font-medium text-fg">
                            سؤال خود را بپرسید
                          </p>
                          <p className="mt-1 text-xs text-mute">
                            پاسخ‌ها فقط توسط پشتیبانی پویا کلود ثبت می‌شوند.
                          </p>
                        </div>
                        {!authed ? (
                          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-line/70 bg-ink/30 px-4 py-3">
                            <p className="text-sm text-mute">
                              برای ثبت پرسش وارد حساب شوید.
                            </p>
                            <Link
                              href={`/auth?next=/product/${product.slug}`}
                              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-fg"
                            >
                              ورود / ثبت‌نام
                            </Link>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            <textarea
                              className="input-field min-h-24 resize-y"
                              placeholder="مثلاً: آیا گارانتی شرکتی دارد؟ رنگ مشکی موجود است؟"
                              value={questionBody}
                              onChange={(e) => setQuestionBody(e.target.value)}
                              maxLength={1000}
                            />
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <span className="text-xs text-mute">
                                حداقل ۵ کاراکتر
                              </span>
                              <button
                                type="button"
                                disabled={
                                  socialBusy || questionBody.trim().length < 5
                                }
                                onClick={submitQuestion}
                                className="btn-primary w-auto px-6"
                              >
                                {socialBusy ? "در حال ارسال…" : "ثبت پرسش"}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {questions.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-line/60 px-4 py-10 text-center">
                          <p className="text-sm text-fg/80">
                            هنوز پرسشی ثبت نشده
                          </p>
                          <p className="mt-1 text-xs text-mute">
                            اگر ابهامی دارید، همین‌جا بپرسید.
                          </p>
                        </div>
                      ) : (
                        <ul className="space-y-3">
                          {questions.map((q) => {
                            const hasAnswers = (q.answers || []).length > 0;
                            return (
                              <li
                                key={q.id}
                                className="overflow-hidden rounded-2xl border border-line/60 bg-panel/20"
                              >
                                <div className="flex gap-3 px-4 py-4 sm:px-5">
                                  <AvatarMark
                                    name={q.user?.name || "کاربر"}
                                    tone="warm"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="rounded-md bg-warm/10 px-2 py-0.5 text-[11px] font-medium text-warm">
                                        پرسش
                                      </span>
                                      <span className="text-sm font-medium text-fg/90">
                                        {q.user?.name || "کاربر"}
                                      </span>
                                      <span className="text-xs text-mute">
                                        · {formatDate(q.createdAt)}
                                      </span>
                                    </div>
                                    <p className="mt-2 text-sm leading-7 text-fg/90">
                                      {q.body}
                                    </p>
                                  </div>
                                </div>

                                {hasAnswers ? (
                                  <ul className="space-y-0 border-t border-line/50 bg-accent/[0.04]">
                                    {q.answers.map((a) => (
                                      <li
                                        key={a.id}
                                        className="flex gap-3 border-r-[3px] border-accent/50 px-4 py-4 sm:px-5"
                                      >
                                        <AvatarMark
                                          name="پ"
                                          tone="accent"
                                        />
                                        <div className="min-w-0 flex-1">
                                          <div className="flex flex-wrap items-center gap-2">
                                            <span className="rounded-md bg-accent/15 px-2 py-0.5 text-[11px] font-medium text-accent">
                                              پاسخ پشتیبانی
                                            </span>
                                            <span className="text-xs text-mute">
                                              {a.user?.name ||
                                                "پشتیبانی پویا کلود"}{" "}
                                              · {formatDate(a.createdAt)}
                                            </span>
                                          </div>
                                          <p className="mt-2 text-sm leading-7 text-mute whitespace-pre-line">
                                            {a.body}
                                          </p>
                                        </div>
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <div className="flex items-center gap-2 border-t border-line/50 bg-amber-500/[0.06] px-4 py-3 text-xs text-amber-100/80 sm:px-5">
                                    <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-300/80" />
                                    در انتظار پاسخ پشتیبانی…
                                  </div>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>

                {/* Sticky summary card (RTL: left side) */}
                <aside className="hidden lg:block">
                  <div className="sticky top-24 space-y-4 rounded-2xl border border-line/70 bg-panel/60 p-4 backdrop-blur-sm">
                    <div className="flex gap-3">
                      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-line/50 bg-ink">
                        {images[0] ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={images[0]}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : null}
                      </div>
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-sm font-medium leading-6">
                          {product.title}
                        </p>
                        {selectedVariant && (
                          <p className="mt-2 flex items-center gap-2 text-xs text-mute">
                            <span
                              className="h-3.5 w-3.5 rounded-full border border-white/20"
                              style={{
                                backgroundColor: selectedVariant.hex || "#64748b",
                              }}
                            />
                            {selectedVariant.name}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2 border-y border-line/50 py-3 text-xs text-mute">
                      <p>ارسال توسط پویا کلود</p>
                      {product.warranty && <p>گارانتی: {product.warranty}</p>}
                      <p>
                        {displayInStock
                          ? "موجود در انبار"
                          : "ناموجود"}
                      </p>
                    </div>

                    <p className="text-xl font-semibold" dir="ltr">
                      {formatPrice(displayPrice, product.currency)}
                    </p>
                    {displayInStock && canBuy && (
                      <p className="text-xs text-warm">موجود برای ارسال سریع</p>
                    )}

                    {canBuy ? (
                      <button onClick={addToCart} className="btn-primary">
                        افزودن به سبد خرید
                      </button>
                    ) : (
                      <p className="rounded-xl border border-line px-3 py-2 text-xs text-mute">
                        امکان افزودن این گزینه به سبد نیست.
                      </p>
                    )}
                    <button
                      disabled={busy}
                      onClick={createAlert}
                      className="btn-ghost w-full text-xs"
                    >
                      اطلاع‌رسانی کاهش قیمت
                    </button>
                  </div>
                </aside>
              </div>
            </section>

            {/* Alternatives / fallback */}
            {showFallbacks && (
              <section className="space-y-4">
                <h2 className="font-display text-xl font-semibold">
                  پیشنهادهای جایگزین
                </h2>
                <p className="text-sm text-mute">
                  گزینه‌های مشابه از موجودی فروشگاه یا منابع بیرونی
                </p>
                <div className="flex gap-3 overflow-x-auto pb-2 snap-x">
                  {alternatives.map((p) => (
                    <ProductMiniCard key={p.id} p={p} />
                  ))}
                </div>
              </section>
            )}

            {/* Similar */}
            {similar.length > 0 && (
              <section className="space-y-4">
                <h2 className="font-display text-xl font-semibold">
                  کالاهای مشابه
                </h2>
                <div className="flex gap-3 overflow-x-auto pb-2 snap-x">
                  {similar.map((p) => (
                    <ProductMiniCard key={p.id} p={p} />
                  ))}
                </div>
              </section>
            )}

            <div className="text-center">
              <Link href="/shop" className="text-sm text-mute hover:text-fg">
                ← بازگشت به فروشگاه
              </Link>
            </div>
          </div>
        )}
      {/* Mobile sticky buy bar */}
      {!loading && product && canBuy && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line/80 bg-ink/95 px-4 py-3 backdrop-blur-xl lg:hidden">
          <div className="mx-auto flex max-w-6xl items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs text-mute">{product.title}</p>
              <p className="font-semibold" dir="ltr">
                {formatPrice(displayPrice, product.currency)}
              </p>
            </div>
            <button onClick={addToCart} className="btn-primary w-auto shrink-0 px-6">
              افزودن به سبد
            </button>
          </div>
        </div>
      )}
    </AppShell>
  );
}
