"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { cart } from "@/lib/cart";
import { recentAffinity } from "@/lib/recentSearches";
import { formatPrice, type Product } from "@/lib/format";
import { ShopHeader } from "@/components/ShopHeader";

export default function ProductPage() {
  const params = useParams();
  const router = useRouter();
  const slug = String(params.slug || "");
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!slug) return;
    (async () => {
      setLoading(true);
      try {
        const data = await api.product(slug);
        setProduct(data.product);
        if (data.product?.id) {
          recentAffinity.rememberView({
            productId: data.product.id,
            slug: data.product.slug,
            title: data.product.title,
            category: data.product.category,
            brand: data.product.brand,
          });
        }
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

  function addToCart() {
    if (!product) return;
    if (product.source !== "owned" || !product.inStock) {
      setError("فقط کالاهای خودیِ موجود را می‌توان به سبد اضافه کرد.");
      return;
    }
    cart.add({
      productId: product.id,
      slug: product.slug,
      title: product.title,
      price: product.price,
      currency: product.currency,
      source: product.source,
      inStock: product.inStock,
      category: product.category,
      brand: product.brand,
    });
    setInfo("به سبد اضافه شد.");
    setError(null);
    recentAffinity.rememberCart({
      productId: product.id,
      slug: product.slug,
      title: product.title,
      category: product.category,
      brand: product.brand,
    });
    api.track("add_to_cart", {
      productId: product.id,
      category: product.category,
      brand: product.brand,
    }).catch(() => {});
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
          maxPrice: product.price,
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

  const canBuy =
    product && product.source === "owned" && product.inStock;

  return (
    <div className="min-h-screen">
      <ShopHeader active="shop" />
      <main className="mx-auto max-w-5xl px-5 py-8 sm:py-10">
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
          <div className="animate-in grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="relative min-h-[280px] overflow-hidden rounded-[28px] border border-line/70 bg-ink">
              {product.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={product.imageUrl}
                  alt={product.title}
                  className="h-full min-h-[320px] w-full object-cover"
                />
              ) : (
                <div className="flex min-h-[320px] items-end bg-gradient-to-br from-accent/20 via-panel to-ink p-8">
                  <p className="font-display text-5xl font-semibold text-white/15">
                    P
                  </p>
                </div>
              )}
              <div className="absolute inset-x-0 top-0 flex flex-wrap gap-2 p-4">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium backdrop-blur-sm ${
                    product.source === "owned"
                      ? "bg-accent/30 text-accent"
                      : "bg-black/40 text-mute"
                  }`}
                >
                  {product.source === "owned"
                    ? "موجودی خودی"
                    : "پیشنهاد بیرونی"}
                </span>
                <span
                  className={`rounded-full px-3 py-1 text-xs backdrop-blur-sm ${
                    product.inStock
                      ? "bg-black/40 text-mute"
                      : "bg-red-500/30 text-red-200"
                  }`}
                >
                  {product.inStock ? "موجود" : "ناموجود"}
                </span>
              </div>
            </div>

            <div className="space-y-5">
              {product.brand && (
                <p className="text-sm text-mute">{product.brand}</p>
              )}
              <h1 className="font-display text-3xl font-semibold tracking-tight">
                {product.title}
              </h1>
              <p className="text-2xl font-semibold" dir="ltr">
                {formatPrice(product.price, product.currency)}
              </p>
              {product.description && (
                <p className="text-sm leading-7 text-mute">
                  {product.description}
                </p>
              )}
              {product.category && (
                <p className="text-xs text-mute">
                  دسته:{" "}
                  {product.categoryLabel || product.category}
                </p>
              )}

              <div className="flex flex-col gap-3 pt-2">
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
                  <p className="rounded-2xl border border-line px-4 py-3 text-sm text-mute">
                    {product.source !== "owned"
                      ? "این پیشنهاد بیرونی است و مستقیم از پویا کلود سفارش داده نمی‌شود."
                      : "این کالا فعلاً ناموجود است."}
                  </p>
                )}
                <button
                  disabled={busy}
                  onClick={createAlert}
                  className="btn-ghost w-full"
                >
                  ساخت هشدار قیمت (پیش‌نویس)
                </button>
                <a href="/shop" className="text-center text-sm text-mute hover:text-white">
                  ← بازگشت به فروشگاه
                </a>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
