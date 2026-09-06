/**
 * Local multilingual-ish embedding via hashed TF + Persian synonym expansion.
 * Used when OPENAI_API_KEY is absent; good enough for ~200 catalog SKUs.
 */
import { createHash } from "crypto";

export const LOCAL_EMBED_MODEL = "local-hash-tf-v1";
export const LOCAL_DIM = 384;

/** Synonym / stem expansions so casual Persian matches catalog text */
const SYNONYMS = {
  لپتاپ: ["لپ‌تاپ", "لپ تاپ", "notebook", "laptop", "لپتاپ", "مک‌بوک", "macbook"],
  لپ‌تاپ: ["لپتاپ", "لپ تاپ", "notebook", "laptop", "مک‌بوک"],
  مک‌بوک: ["macbook", "لپتاپ", "لپ‌تاپ", "دانشجویی"],
  دانشجویی: ["دانشجو", "دانشگاهی", "student", "سبک", "ارزان", "مک‌بوک ایر"],
  دانشجو: ["دانشجویی", "student"],
  موبایل: ["گوشی", "تلفن", "phone", "smartphone", "آیفون", "گلکسی"],
  گوشی: ["موبایل", "phone", "آیفون", "iphone", "galaxy"],
  آیفون: ["iphone", "apple", "گوشی", "ایفون"],
  ایفون: ["آیفون", "iphone", "apple", "گوشی"],
  iphone: ["آیفون", "ایفون", "apple", "گوشی"],
  سامسونگ: ["samsung", "گلکسی", "galaxy"],
  گلکسی: ["samsung", "سامسونگ", "galaxy"],
  شیائومی: ["xiaomi", "ردمی", "redmi", "پوکو", "poco", "می"],
  ردمی: ["redmi", "شیائومی", "xiaomi"],
  پوکو: ["poco", "شیائومی"],
  اپل: ["apple", "آیفون", "مک", "ایرپاد"],
  هدفون: ["هدست", "ایرفون", "هدفونی", "headphones", "earbuds", "ایرپاد", "بادز"],
  ایرپاد: ["airpods", "ایرفون", "apple"],
  ایرفون: ["هدفون", "earbuds", "بادز"],
  بادز: ["buds", "ایرفون", "galaxy buds"],
  ساعت: ["اسمارت‌واچ", "ساعت هوشمند", "watch", "smartwatch", "اپل واچ"],
  تبلت: ["آیپد", "ipad", "tablet", "تب"],
  آیپد: ["ipad", "تبلت"],
  تلویزیون: ["tv", "تی‌وی", "qled", "oled"],
  گیمینگ: ["بازی", "گیم", "gaming"],
  بازی: ["گیمینگ", "gaming"],
  جارو: ["رباتیک", "vacuum"],
  سبک: ["سبک‌وزن", "اولترابوک", "thin", "ایر"],
  ارزان: ["اقتصادی", "بودجه", "ارزان‌قیمت"],
  اداری: ["کاری", "office", "work"],
  پاوربانک: ["شارژر همراه", "powerbank"],
  شارژر: ["آداپتور", "charger"],
};

const CATEGORY_HINTS = {
  audio: ["صوتی", "هدفون", "اسپیکر", "ایرپاد", "بادز", "ساندبار"],
  accessories: ["لوازم جانبی", "شارژر", "پاوربانک", "کابل", "گارد", "قلم"],
  wearables: ["پوشیدنی", "ساعت", "بند", "اپل واچ", "گلکسی واچ"],
  phones: ["موبایل", "گوشی", "آیفون", "گلکسی", "ردمی", "پوکو"],
  tablets: ["تبلت", "آیپد", "گلکسی تب", "شیائومی پد"],
  laptops: ["لپتاپ", "لپ‌تاپ", "مک‌بوک", "گلکسی بوک", "نوت‌بوک"],
  tv: ["تلویزیون", "qled", "oled", "اسمارت تی‌وی"],
  home: ["خانه", "جارو رباتیک", "تصفیه هوا", "هواپز", "لامپ هوشمند"],
  gaming: ["گیمینگ", "بازی"],
  cameras: ["دوربین"],
  storage: ["ssd", "هارد"],
  networking: ["مودم", "روتر"],
};

function normalize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[آأإٱ]/g, "ا")
    .replace(/[\u200c\u200f]/g, " ")
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(text) {
  const base = normalize(text).split(" ").filter((t) => t.length > 1);
  const out = new Set(base);
  for (const tok of base) {
    const syns = SYNONYMS[tok];
    if (syns) syns.forEach((s) => out.add(normalize(s)));
  }
  return [...out];
}

function hashIndex(token) {
  const h = createHash("sha256").update(token).digest();
  return h.readUInt32BE(0) % LOCAL_DIM;
}

function hashSign(token) {
  return (createHash("sha256").update(`sign:${token}`).digest()[0] & 1) === 0
    ? 1
    : -1;
}

/** Build dense hashed TF vector (L2-normalized) */
export function embedLocal(text) {
  const tokens = tokenize(text);
  const vec = new Array(LOCAL_DIM).fill(0);
  for (const tok of tokens) {
    vec[hashIndex(tok)] += hashSign(tok);
  }
  let norm = 0;
  for (const v of vec) norm += v * v;
  norm = Math.sqrt(norm) || 1;
  return vec.map((v) => v / norm);
}

/** Rich document text for embedding / retrieval */
export function productEmbedText(product, categoryLabel) {
  const hints = CATEGORY_HINTS[product.category] || [];
  let highlights = "";
  try {
    const h = JSON.parse(product.highlights || "[]");
    if (Array.isArray(h)) highlights = h.join(" ");
  } catch {
    /* ignore */
  }
  return [
    product.title,
    product.subtitle,
    product.description,
    product.longDescription,
    product.brand,
    product.category,
    categoryLabel || "",
    highlights,
    product.warranty,
    hints.join(" "),
    product.source === "owned" ? "موجودی خودی پویا کلود" : "پیشنهاد بیرونی",
    product.inStock ? "موجود" : "ناموجود",
    `قیمت ${product.price} تومان`,
  ]
    .filter(Boolean)
    .join(" | ");
}

export { CATEGORY_HINTS, tokenize, normalize };
