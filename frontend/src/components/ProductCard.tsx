"use client";

import { formatPrice, type Product } from "@/lib/format";

export function ProductCard({ product }: { product: Product }) {
  const owned = product.source === "owned";
  return (
    <a
      href={`/product/${product.slug}`}
      className="group block overflow-hidden rounded-[22px] border border-line/80 bg-panel/60 transition hover:border-accent/35 hover:bg-panel/90"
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
          <div className="flex h-full items-end bg-gradient-to-br from-accent/15 via-transparent to-warm/10 p-4">
            <div className="absolute inset-0 opacity-30 [background-image:radial-gradient(circle_at_30%_20%,rgba(62,207,191,0.35),transparent_55%)]" />
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 flex flex-wrap gap-2 bg-gradient-to-t from-ink/90 via-ink/40 to-transparent p-3 pt-10">
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-medium backdrop-blur-sm ${
              owned
                ? "bg-accent/25 text-accent"
                : "bg-white/15 text-mute"
            }`}
          >
            {owned ? "موجودی خودی" : "پیشنهاد بیرونی"}
          </span>
          {!product.inStock && (
            <span className="rounded-full bg-red-500/25 px-2.5 py-1 text-[11px] text-red-200 backdrop-blur-sm">
              ناموجود
            </span>
          )}
        </div>
      </div>
      <div className="space-y-2 p-4">
        {product.brand && (
          <p className="text-xs text-mute">{product.brand}</p>
        )}
        <h3 className="line-clamp-2 text-sm font-semibold leading-6 transition group-hover:text-accent">
          {product.title}
        </h3>
        <p className="text-sm font-medium text-white" dir="ltr">
          {formatPrice(product.price, product.currency)}
        </p>
      </div>
    </a>
  );
}
