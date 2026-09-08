"use client";

import { formatPrice, type Product } from "@/lib/format";

export function ProductCard({ product }: { product: Product }) {
  const owned = product.source === "owned";
  return (
    <a
      href={`/product/${product.slug}`}
      className="group block overflow-hidden rounded-2xl border border-line/70 bg-panel/80 transition hover:border-warm/35 hover:shadow-glow-warm"
    >
      <div className="relative h-44 overflow-hidden bg-ink">
        {product.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.imageUrl}
            alt={product.title}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full items-end bg-gradient-to-br from-accent/15 via-transparent to-warm/15 p-4">
            <div className="absolute inset-0 opacity-30 [background-image:radial-gradient(circle_at_30%_20%,rgba(14,165,233,0.35),transparent_55%),radial-gradient(circle_at_80%_80%,rgba(249,115,22,0.25),transparent_50%)]" />
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 flex flex-wrap gap-2 bg-gradient-to-t from-ink/95 via-ink/50 to-transparent p-3 pt-10">
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-medium backdrop-blur-sm ${
              owned
                ? "bg-warm/20 text-orange-200"
                : "bg-white/15 text-mute"
            }`}
          >
            {owned ? "موجود در انبار" : "پیشنهاد بیرونی"}
          </span>
          {!product.inStock && (
            <span className="rounded-full bg-danger/25 px-2.5 py-1 text-[11px] text-red-200 backdrop-blur-sm">
              ناموجود
            </span>
          )}
        </div>
      </div>
      <div className="space-y-2 p-4">
        {product.brand && (
          <p className="text-xs text-mute">{product.brand}</p>
        )}
        <h3 className="line-clamp-2 text-sm font-semibold leading-6 text-fg transition group-hover:text-warm">
          {product.title}
        </h3>
        <p className="text-sm font-medium text-fg" dir="ltr">
          {formatPrice(product.price, product.currency)}
        </p>
        {product.seller?.name && (
          <p className="text-[11px] text-mute">
            فروشنده: <span className="text-warm/90">{product.seller.name}</span>
          </p>
        )}
      </div>
    </a>
  );
}
