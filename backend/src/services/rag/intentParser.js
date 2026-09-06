import { CATEGORY_META } from "../catalog/seed.js";
import { normalize } from "./localEmbedder.js";

const CATEGORY_ALIASES = [
  { key: "laptops", words: ["لپتاپ", "لپ تاپ", "لپ‌تاپ", "نوت بوک", "نوت‌بوک", "notebook", "laptop", "اولترابوک", "مک‌بوک", "مک بوک", "macbook", "مکبوک"] },
  { key: "phones", words: ["موبایل", "گوشی", "تلفن همراه", "smartphone", "phone", "آیفون", "ایفون", "iphone", "گلکسی", "galaxy", "ردمی", "redmi", "پوکو", "poco", "شیائومی", "xiaomi"] },
  { key: "tablets", words: ["تبلت", "آیپد", "ایپد", "ipad", "تب سامسونگ", "galaxy tab", "پد"] },
  { key: "audio", words: ["هدفون", "ایرفون", "اسپیکر", "میکروفون", "ساندبار", "هدست", "صوتی", "ایرپاد", "ایرپادز", "airpods", "بادز", "buds", "هندزفری", "نویزکنسلینگ", "نویز کنسلینگ"] },
  { key: "wearables", words: ["ساعت هوشمند", "اسمارت واچ", "بند تناسب", "پوشیدنی", "فیتنس", "اپل واچ", "apple watch", "گلکسی واچ"] },
  { key: "tv", words: ["تلویزیون", "تی وی", "tv", "qled", "oled"] },
  { key: "gaming", words: ["گیمینگ", "بازی", "کنسول", "دسته بازی"] },
  { key: "cameras", words: ["دوربین", "لنز", "گیمبال", "اکشن کم"] },
  { key: "storage", words: ["ssd", "هارد", "فلش", "کارت حافظه", "nas", "ذخیره"] },
  { key: "networking", words: ["مودم", "روتر", "وای فای", "وای‌فای", "سوییچ", "شبکه"] },
  { key: "home", words: ["جارو", "قهوه", "تصفیه هوا", "چراغ هوشمند", "خانه", "رباتیک", "هواپز"] },
  { key: "accessories", words: ["هاب", "پاوربانک", "کیبورد", "ماوس", "گارد", "کابل", "وبکم", "شارژر", "مگ‌سیف", "ایرتگ"] },
];

const PERSIAN_DIGITS = {
  "۰": "0",
  "۱": "1",
  "۲": "2",
  "۳": "3",
  "۴": "4",
  "۵": "5",
  "۶": "6",
  "۷": "7",
  "۸": "8",
  "۹": "9",
  "٠": "0",
  "١": "1",
  "٢": "2",
  "٣": "3",
  "٤": "4",
  "٥": "5",
  "٦": "6",
  "٧": "7",
  "٨": "8",
  "٩": "9",
};

function toAsciiDigits(s) {
  return String(s).replace(/[۰-۹٠-٩]/g, (d) => PERSIAN_DIGITS[d] || d);
}

/**
 * Parse Iranian price slang into integer تومان.
 * Examples: "زیر ۴۰ میلیون", "زیر ۱۰۰ تومن" (slang → 100M for expensive cats),
 * "تا ۵ میلیون", "کمتر از ۲ mil"
 */
export function extractPriceConstraints(rawQuery) {
  const q = toAsciiDigits(normalize(rawQuery));
  let maxPrice = null;
  let minPrice = null;

  const under =
    /(?:زیر|تا|کمتر از|حداکثر|max(?:imum)?)\s*([\d.,]+)\s*(میلیون|mln|m|هزار|هزارتومان|تومن|تومان|تومنی)?/i.exec(
      q
    ) ||
    /([\d.,]+)\s*(میلیون|هزار)?\s*(?:تومن|تومان)?\s*(?:باشه|میخوام|می‌خوام|بشه)/i.exec(q);

  if (under) {
    const num = parseFloat(String(under[1]).replace(/,/g, ""));
    const unit = (under[2] || "").toLowerCase();
    if (!Number.isNaN(num)) {
      maxPrice = scalePrice(num, unit, q);
    }
  }

  // bare "قیمت X میلیون"
  if (maxPrice == null) {
    const bare = /([\d.,]+)\s*(میلیون)/i.exec(q);
    if (bare) {
      maxPrice = scalePrice(parseFloat(bare[1].replace(/,/g, "")), "میلیون", q);
    }
  }

  const over = /(?:بالای|بیشتر از|حداقل|از)\s*([\d.,]+)\s*(میلیون|هزار|تومن|تومان)?/i.exec(q);
  if (over && /بالای|بیشتر از|حداقل/.test(q)) {
    const num = parseFloat(String(over[1]).replace(/,/g, ""));
    const unit = (over[2] || "").toLowerCase();
    if (!Number.isNaN(num)) minPrice = scalePrice(num, unit, q);
  }

  return { maxPrice, minPrice };
}

function scalePrice(num, unit, fullQuery) {
  if (unit.includes("میلیون") || unit === "m" || unit === "mln") {
    return Math.round(num * 1_000_000);
  }
  if (unit.includes("هزار")) {
    return Math.round(num * 1_000);
  }
  // Slang: "۱۰۰ تومن" for phones/laptops ≈ 100 million
  if (unit.includes("توم") || unit === "") {
    if (num >= 1_000_000) return Math.round(num);
    if (num >= 50 && num <= 500 && /(لپ|گوشی|موبایل|ساعت|گیم)/.test(fullQuery)) {
      return Math.round(num * 1_000_000);
    }
    if (num < 1000) return Math.round(num * 1_000_000); // "زیر ۱۰۰ تومن" → 100M
    return Math.round(num);
  }
  return Math.round(num);
}

/** Strong product-line cues beat fuzzy semantic category guesses. */
const PRODUCT_FAMILIES = [
  { re: /\biphone\b|ایفون|آیفون|ايفون|آيفون/, category: "phones", brand: "Apple" },
  { re: /\bipad\b|آیپد|ایپد|ايباد/, category: "tablets", brand: "Apple" },
  { re: /\bmacbook\b|مک\s*بوک|مکبوک/, category: "laptops", brand: "Apple" },
  { re: /\bairpods?\b|ایرپادز?|ايرپاد/, category: "audio", brand: "Apple" },
  { re: /گلکسی\s*تب|galaxy\s*tab/, category: "tablets", brand: "Samsung" },
  { re: /گلکسی\s*(s|a|z|note|ultra)|galaxy\s*(s|a|z|note|ultra)/i, category: "phones", brand: "Samsung" },
  { re: /گلکسی\s*واچ|galaxy\s*watch/, category: "wearables", brand: "Samsung" },
  { re: /گلکسی\s*بادز|galaxy\s*buds/, category: "audio", brand: "Samsung" },
  { re: /\bredmi\b|ردمی/, category: "phones", brand: "Xiaomi" },
  { re: /\bpoco\b|پوکو/, category: "phones", brand: "Xiaomi" },
];

export function extractProductFamily(rawQuery) {
  const q = normalize(rawQuery);
  for (const row of PRODUCT_FAMILIES) {
    if (row.re.test(q) || row.re.test(String(rawQuery || ""))) {
      return { category: row.category, brand: row.brand };
    }
  }
  return null;
}

export function extractCategory(rawQuery) {
  const family = extractProductFamily(rawQuery);
  if (family?.category) return family.category;
  const q = normalize(rawQuery);
  let best = null;
  let bestScore = 0;
  for (const row of CATEGORY_ALIASES) {
    let score = 0;
    for (const w of row.words) {
      if (q.includes(normalize(w))) score += w.length;
    }
    if (score > bestScore) {
      bestScore = score;
      best = row.key;
    }
  }
  return best;
}

const BRAND_ALIASES = [
  { brand: "Apple", words: ["اپل", "apple", "آیفون", "ایفون", "iphone", "مک‌بوک", "مک بوک", "مکبوک", "macbook", "ایرپاد", "ایرپادز", "airpods", "آیپد", "ایپد", "ipad", "اپل واچ", "مک"] },
  { brand: "Samsung", words: ["سامسونگ", "samsung", "گلکسی", "galaxy", "بادز"] },
  { brand: "Xiaomi", words: ["شیائومی", "xiaomi", "ردمی", "redmi", "پوکو", "poco"] },
];

export function extractBrand(rawQuery) {
  const family = extractProductFamily(rawQuery);
  if (family?.brand) return family.brand;
  const q = normalize(rawQuery);
  let best = null;
  let bestScore = 0;
  for (const row of BRAND_ALIASES) {
    let score = 0;
    for (const w of row.words) {
      if (q.includes(normalize(w))) score += w.length;
    }
    if (score > bestScore) {
      bestScore = score;
      best = row.brand;
    }
  }
  return best;
}

export function extractKeywords(rawQuery) {
  const q = normalize(rawQuery);
  const stop = new Set([
    "من", "یه", "یک", "میخوام", "می‌خوام", "میخواهم", "بده", "نشون", "نشون",
    "زیر", "بالای", "تا", "با", "برای", "که", "از", "به", "این", "اون",
    "تومن", "تومان", "میلیون", "هزار", "لطفا", "لطفاً", "چی", "چیز",
    "دارید", "داری", "هست", "باشه", "بشه", "پیدا", "کن", "کنید",
  ]);
  return q
    .split(" ")
    .filter((t) => t.length > 1 && !stop.has(t) && !/^\d+$/.test(t));
}

/**
 * Rule-based intent (always available). OpenAI can refine later.
 */
export function parseIntentLocal(rawQuery, uiCategory = null) {
  const { maxPrice, minPrice } = extractPriceConstraints(rawQuery);
  const family = extractProductFamily(rawQuery);
  const category = uiCategory || family?.category || extractCategory(rawQuery);
  const brand = family?.brand || extractBrand(rawQuery);
  const keywords = extractKeywords(rawQuery);
  const label = CATEGORY_META.find((c) => c.key === category)?.labelFa;

  const rewrittenParts = [
    ...keywords,
    label || "",
    brand || "",
    maxPrice != null ? `قیمت حداکثر ${maxPrice}` : "",
    minPrice != null ? `قیمت حداقل ${minPrice}` : "",
  ].filter(Boolean);

  const chips = [];
  if (category) chips.push({ type: "category", value: category, label: label || category });
  if (maxPrice != null) {
    chips.push({
      type: "maxPrice",
      value: maxPrice,
      label: `تا ${maxPrice.toLocaleString("fa-IR")} تومان`,
    });
  }
  if (minPrice != null) {
    chips.push({
      type: "minPrice",
      value: minPrice,
      label: `از ${minPrice.toLocaleString("fa-IR")} تومان`,
    });
  }

  const summary = buildSummary({ category, label, maxPrice, minPrice, keywords });

  return {
    rawQuery,
    category: category || null,
    brand: brand || null,
    categorySource: category ? (uiCategory ? "ui" : "rules") : null,
    maxPrice,
    minPrice,
    keywords,
    rewrittenQuery: rewrittenParts.join(" ") || rawQuery,
    chips,
    summary,
    source: "rules",
  };
}

function buildSummary({ category, label, maxPrice, minPrice, keywords }) {
  const bits = [];
  if (label || category) bits.push(`دسته «${label || category}»`);
  if (keywords.length) bits.push(`تمرکز روی ${keywords.slice(0, 4).join("، ")}`);
  if (maxPrice != null) bits.push(`حداکثر قیمت ${maxPrice.toLocaleString("fa-IR")} تومان`);
  if (minPrice != null) bits.push(`حداقل قیمت ${minPrice.toLocaleString("fa-IR")} تومان`);
  if (!bits.length) return "جست‌وجوی معنایی روی کاتالوگ";
  return `درخواست شما این‌طور فهمیده شد: ${bits.join("؛ ")}.`;
}
