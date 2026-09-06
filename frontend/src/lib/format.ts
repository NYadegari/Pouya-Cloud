export type SpecItem = { key: string; value: string };
export type SpecGroup = { title: string; items: SpecItem[] };

export type ColorVariant = {
  id: string;
  name: string;
  hex: string;
  price: number;
  inStock: boolean;
  imageUrl?: string | null;
};

/** Format IRT-style integer prices for Persian UI */
export function formatPrice(amount: number, currency = "IRT") {
  const n = Number(amount) || 0;
  const formatted = new Intl.NumberFormat("fa-IR").format(n);
  if (currency === "IRT" || currency === "IRR") {
    return `${formatted} تومان`;
  }
  return `${formatted} ${currency}`;
}

export type Product = {
  id: string;
  slug: string;
  title: string;
  subtitle?: string;
  description?: string;
  longDescription?: string;
  expertReview?: string;
  price: number;
  currency: string;
  inStock: boolean;
  imageUrl?: string | null;
  images?: string[];
  colorVariants?: ColorVariant[];
  highlights?: string[];
  specs?: { groups?: SpecGroup[] };
  warranty?: string;
  rating?: number;
  reviewCount?: number;
  featured?: boolean;
  source: string;
  category?: string | null;
  categoryLabel?: string | null;
  brand?: string | null;
  sellerId?: string | null;
  seller?: { id: string; name: string; slug: string } | null;
};

export type Category = {
  key: string;
  label: string;
  count: number;
};

export type SearchChip = {
  type: string;
  value: string | number;
  label: string;
};

export type SearchInterpretation = {
  summary?: string;
  category?: string | null;
  maxPrice?: number | null;
  minPrice?: number | null;
  rewrittenQuery?: string;
  chips?: SearchChip[];
  embeddingModel?: string;
  source?: string;
  relaxed?: string;
};
