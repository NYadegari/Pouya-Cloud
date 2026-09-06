/**
 * Product serialization + Digikala-style PDP enrichment helpers.
 */
import { CATEGORY_META } from "./seed.js";

export function labelFor(category) {
  return CATEGORY_META.find((c) => c.key === category)?.labelFa || category || null;
}

function safeJson(raw, fallback) {
  if (raw == null || raw === "") return fallback;
  if (typeof raw !== "string") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function galleryUrls(p) {
  const fromJson = safeJson(p.images, []);
  const list = Array.isArray(fromJson)
    ? fromJson.map(String).filter(Boolean)
    : [];
  if (p.imageUrl && !list.includes(p.imageUrl)) list.unshift(p.imageUrl);
  return list.length ? list : p.imageUrl ? [p.imageUrl] : [];
}

function normalizeColorVariants(raw, basePrice, baseInStock) {
  const list = safeJson(raw, []);
  if (!Array.isArray(list)) return [];
  return list
    .map((v, i) => {
      if (!v || typeof v !== "object") return null;
      const name = String(v.name || v.color || "").trim();
      if (!name) return null;
      const id =
        String(v.id || "")
          .trim()
          .replace(/\s+/g, "-")
          .slice(0, 64) || `color-${i + 1}`;
      return {
        id,
        name,
        hex: String(v.hex || "#64748b").trim() || "#64748b",
        price: Number.isFinite(Number(v.price))
          ? Math.max(0, Math.round(Number(v.price)))
          : Number(basePrice) || 0,
        inStock: v.inStock === undefined ? Boolean(baseInStock) : Boolean(v.inStock),
        imageUrl: v.imageUrl ? String(v.imageUrl) : null,
      };
    })
    .filter(Boolean);
}

/** Compact card shape for lists / similar / browse */
export function serializeProductCard(p, extras = {}) {
  const images = galleryUrls(p);
  const colorVariants = normalizeColorVariants(
    p.colorVariants,
    p.price,
    p.inStock
  );
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    subtitle: p.subtitle || "",
    description: p.description,
    price: p.price,
    currency: p.currency,
    inStock: p.inStock,
    imageUrl: images[0] || p.imageUrl || null,
    images,
    colorVariants,
    source: p.source,
    category: p.category,
    categoryLabel: labelFor(p.category),
    brand: p.brand,
    rating: Number(p.rating) || 0,
    reviewCount: Number(p.reviewCount) || 0,
    featured: Boolean(p.featured),
    warranty: p.warranty || "",
    sellerId: p.sellerId || null,
    seller: extras.seller || null,
  };
}

/** Full PDP payload */
export function serializeProductDetail(p, extras = {}) {
  const card = serializeProductCard(p, extras);
  const highlights = safeJson(p.highlights, []);
  const specs = safeJson(p.specs, { groups: [] });
  const longDescription = p.longDescription || p.description || "";
  return {
    ...card,
    longDescription,
    expertReview: expertReviewFor(p),
    highlights: Array.isArray(highlights) ? highlights : [],
    specs:
      specs && typeof specs === "object"
        ? specs
        : { groups: [] },
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

function hash01(str) {
  let h = 0;
  for (const ch of String(str)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (h % 1000) / 1000;
}

function galleryFor(slug, brand, cover) {
  const bg =
    brand === "Apple"
      ? "1a1a1a"
      : brand === "Samsung"
        ? "0b1f3a"
        : brand === "Xiaomi"
          ? "ff6900"
          : "1e293b";
  const base = cover || `https://placehold.co/800x800/${bg}/ffffff/png?text=${encodeURIComponent(slug.slice(0, 20))}`;
  const variants = ["نمای جلو", "نمای پشت", "جزئیات", "در جعبه"];
  return [
    base,
    ...variants.slice(1).map((label, i) => {
      const t = encodeURIComponent(`${slug.slice(0, 14)} ${label}`);
      return `https://placehold.co/800x800/${bg}/ffffff/png?text=${t}&font=roboto&v=${i + 2}`;
    }),
  ];
}

const SPEC_TEMPLATES = {
  phones: [
    {
      title: "مشخصات کلی",
      items: [
        ["سیستم‌عامل", "بر اساس مدل"],
        ["شبکه", "۵G / ۴G"],
        ["سیم‌کارت", "دو سیم‌کارت"],
      ],
    },
    {
      title: "صفحه نمایش",
      items: [
        ["نوع", "AMOLED / OLED"],
        ["رفرش‌ریت", "۱۲۰ هرتز"],
        ["محافظت", "گوریلا گلس"],
      ],
    },
    {
      title: "باتری و شارژ",
      items: [
        ["ظرفیت تقریبی", "۴۰۰۰–۵۰۰۰ میلی‌آمپر"],
        ["شارژ سریع", "پشتیبانی می‌شود"],
        ["شارژ بی‌سیم", "بسته به مدل"],
      ],
    },
  ],
  tablets: [
    {
      title: "نمایشگر و عملکرد",
      items: [
        ["کاربری", "مطالعه، نوت، مدیا"],
        ["قلم", "سازگار با قلم رسمی برند"],
        ["بلندگو", "استریو"],
      ],
    },
  ],
  laptops: [
    {
      title: "سخت‌افزار",
      items: [
        ["کاربری پیشنهادی", "دانشجو / اداری / تولید محتوا"],
        ["صفحه‌کلید", "با نور پس‌زمینه"],
        ["پورت‌ها", "USB-C و HDMI (بسته به مدل)"],
      ],
    },
  ],
  wearables: [
    {
      title: "سلامت و ورزش",
      items: [
        ["مانیتور ضربان", "دارد"],
        ["GPS", "بسته به مدل"],
        ["مقاومت آب", "شنا / روزمره"],
      ],
    },
  ],
  audio: [
    {
      title: "صدا",
      items: [
        ["نویزکنسلینگ", "بسته به مدل"],
        ["میکروفون", "برای تماس"],
        ["اتصال", "بلوتوث"],
      ],
    },
  ],
  tv: [
    {
      title: "تصویر",
      items: [
        ["رزولوشن", "۴K UHD"],
        ["هوشمند", "سیستم‌عامل هوشمند"],
        ["HDR", "پشتیبانی می‌شود"],
      ],
    },
  ],
  home: [
    {
      title: "خانه هوشمند",
      items: [
        ["کنترل از اپ", "دارد"],
        ["اتصال", "Wi-Fi"],
        ["نگهداری", "فیلتر / مخزن قابل شستشو"],
      ],
    },
  ],
  accessories: [
    {
      title: "مشخصات",
      items: [
        ["سازگاری", "بر اساس برند دستگاه"],
        ["طول کابل / ظرفیت", "طبق عنوان کالا"],
        ["گارانتی اصالت", "پویا کلود"],
      ],
    },
  ],
};

function specsFor(category, brand, title) {
  const groups = (SPEC_TEMPLATES[category] || SPEC_TEMPLATES.accessories).map(
    (g) => ({
      title: g.title,
      items: g.items.map(([key, value]) => ({
        key,
        value: value.includes("برند") ? `${brand}` : value,
      })),
    })
  );
  groups[0]?.items?.unshift({ key: "نام کالا", value: title });
  groups[0]?.items?.unshift({ key: "برند", value: brand || "—" });
  return { groups };
}

function highlightsFor(category, brand, inStock) {
  const base = [
    `برند ${brand}`,
    category === "phones"
      ? "مناسب عکاسی و استفاده روزمره"
      : category === "laptops"
        ? "مناسب کار و دانشگاه"
        : category === "home"
          ? "مناسب خانه و آپارتمان"
          : "کیفیت ساخت قابل اعتماد",
    inStock ? "آماده ارسال از موجودی خودی" : "وضعیت موجودی را بررسی کنید",
  ];
  return base.slice(0, 4);
}

function warrantyFor(source, brand) {
  if (source === "external") return "وابسته به فروشنده بیرونی";
  if (brand === "Apple") return "۱۸ ماه گارانتی اصالت و سلامت فیزیکی";
  if (brand === "Samsung") return "۱۸ ماه گارانتی رسمی شرکتی";
  return "۱۲ ماه گارانتی اصالت پویا کلود";
}

const COLOR_PALETTES = {
  phones: [
    { id: "black", name: "مشکی", hex: "#1c1c1e" },
    { id: "white", name: "سفید", hex: "#f5f5f7" },
    { id: "blue", name: "آبی", hex: "#3b82f6" },
    { id: "titanium", name: "تیتانیومی", hex: "#8a8d91" },
  ],
  tablets: [
    { id: "space-gray", name: "خاکستری فضایی", hex: "#535353" },
    { id: "silver", name: "نقره‌ای", hex: "#c0c0c0" },
  ],
  laptops: [
    { id: "space-gray", name: "خاکستری", hex: "#5a5a5a" },
    { id: "silver", name: "نقره‌ای", hex: "#d0d0d0" },
    { id: "midnight", name: "میدنایت", hex: "#1e293b" },
  ],
  wearables: [
    { id: "black", name: "مشکی", hex: "#111111" },
    { id: "starlight", name: "استارلایت", hex: "#e8dcc8" },
    { id: "green", name: "سبز", hex: "#3f6f5a" },
  ],
  audio: [
    { id: "white", name: "سفید", hex: "#f8fafc" },
    { id: "black", name: "مشکی", hex: "#0f172a" },
  ],
  default: [
    { id: "black", name: "مشکی", hex: "#111827" },
    { id: "white", name: "سفید", hex: "#f8fafc" },
    { id: "gray", name: "خاکستری", hex: "#6b7280" },
  ],
};

function colorVariantsFor(p) {
  const h = hash01(p.slug || p.title || "x");
  const palette =
    COLOR_PALETTES[p.category] || COLOR_PALETTES.default;
  const count = 2 + Math.floor(h * 2); // 2–3 colors
  const picked = palette.slice(0, Math.min(count, palette.length));
  const base = Number(p.price) || 0;
  return picked.map((c, i) => ({
    id: c.id,
    name: c.name,
    hex: c.hex,
    price: Math.max(0, Math.round(base * (1 + i * 0.03))),
    inStock: i === 0 ? Boolean(p.inStock) : h + i * 0.2 < 0.85,
    imageUrl: null,
  }));
}

function subtitleFor(title, brand, slug) {
  const eng = String(slug || "")
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
  return `${brand} ${eng}`.slice(0, 120);
}

function longDescriptionFor(p) {
  const label = labelFor(p.category) || "کالا";
  return [
    p.description,
    "",
    `این ${label} از برند ${p.brand} در فروشگاه پویا کلود ارائه می‌شود.`,
    p.source === "owned"
      ? "در صورت موجود بودن، سفارش مستقیم از موجودی خودی ثبت می‌شود و ارسال طبق رویه فروشگاه انجام خواهد شد."
      : "این مورد به‌صورت پیشنهاد بیرونی نمایش داده می‌شود؛ برای خرید نهایی به منبع لینک داده می‌شود.",
    "",
    "قبل از خرید، مشخصات فنی جدول زیر را با نیاز خود (باتری، صفحه، پورت‌ها و گارانتی) مطابقت دهید.",
  ].join("\n");
}

function expertReviewFor(p) {
  const label = labelFor(p.category) || "کالا";
  return [
    `بررسی تخصصی ${p.title}`,
    "",
    `${p.title} از برند ${p.brand || "نامشخص"} در دستهٔ ${label} قرار می‌گیرد.`,
    p.description || "",
    "",
    "در ارزیابی کاربردی، تمرکز روی کیفیت ساخت، تناسب قیمت با امکانات، و تجربهٔ استفاده روزمره است.",
    p.source === "owned"
      ? "نسخهٔ عرضه‌شده در پویا کلود از موجودی خودی تأمین می‌شود و امکان پیگیری سفارش داخل فروشگاه وجود دارد."
      : "این آیتم به‌صورت پیشنهاد بیرونی نمایش داده می‌شود؛ شرایط گارانتی و ارسال را از منبع نهایی بررسی کنید.",
    "",
    "پیشنهاد می‌شود قبل از خرید، مشخصات فنی و رنگ/موجودی را با نیاز خود مقایسه کنید.",
  ]
    .filter((line, i, arr) => !(line === "" && arr[i - 1] === ""))
    .join("\n");
}

/** Build Prisma-ready PDP fields for a catalog row */
export function buildPdpFields(p) {
  const h = hash01(p.slug || p.title || "x");
  const rating = Number(p.rating) > 0 ? Number(p.rating) : Math.round((3.8 + h * 1.2) * 10) / 10;
  const reviewCount =
    Number(p.reviewCount) > 0
      ? Number(p.reviewCount)
      : Math.floor(40 + h * 2200);
  const existingImages = galleryUrls(p);
  const images =
    existingImages.length >= 2
      ? existingImages
      : galleryFor(p.slug, p.brand, p.imageUrl || existingImages[0]);
  const existingHighlights = safeJson(p.highlights, []);
  const highlights =
    Array.isArray(existingHighlights) && existingHighlights.length
      ? existingHighlights
      : highlightsFor(p.category, p.brand, p.inStock);
  const existingSpecs = safeJson(p.specs, null);
  const specs =
    existingSpecs?.groups?.length
      ? existingSpecs
      : specsFor(p.category, p.brand, p.title);
  const existingColors = normalizeColorVariants(
    p.colorVariants,
    p.price,
    p.inStock
  );
  const colorVariants =
    existingColors.length > 0 ? existingColors : colorVariantsFor(p);
  return {
    subtitle: p.subtitle || subtitleFor(p.title, p.brand, p.slug),
    longDescription: p.longDescription || longDescriptionFor(p),
    images: JSON.stringify(images),
    highlights: JSON.stringify(highlights),
    specs: JSON.stringify(specs),
    colorVariants: JSON.stringify(colorVariants),
    warranty: p.warranty || warrantyFor(p.source, p.brand),
    rating,
    reviewCount,
    featured: Boolean(p.featured) || h > 0.88,
    imageUrl: p.imageUrl || images[0],
    // Keep base price aligned with first color when generating
    price: colorVariants[0]?.price ?? p.price,
    inStock: colorVariants.some((c) => c.inStock)
      ? true
      : Boolean(p.inStock),
  };
}

/** Fill missing PDP fields on existing rows (no wipe, no re-embed) */
export async function ensureProductPdpFields(prisma) {
  const products = await prisma.product.findMany();
  let updated = 0;
  for (const p of products) {
    const highlights = safeJson(p.highlights, []);
    const specs = safeJson(p.specs, {});
    const images = safeJson(p.images, []);
    const colors = normalizeColorVariants(p.colorVariants, p.price, p.inStock);
    const needs =
      !p.subtitle ||
      !p.longDescription ||
      !Array.isArray(images) ||
      images.length < 2 ||
      !Array.isArray(highlights) ||
      highlights.length === 0 ||
      !specs?.groups?.length ||
      colors.length === 0;
    if (!needs) continue;
    const fields = buildPdpFields(p);
    await prisma.product.update({
      where: { id: p.id },
      data: fields,
    });
    updated += 1;
  }
  return { updated, total: products.length };
}
