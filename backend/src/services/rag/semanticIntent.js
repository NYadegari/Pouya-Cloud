/**
 * Semantic intent enrichment without cloud LLM:
 * embed the query vs category/brand prototypes → fill gaps rules missed.
 */
import { CATEGORY_META } from "../catalog/seed.js";
import { embedBackend, embedQuery } from "./embeddingService.js";
import { cosineSimilarity } from "./vectorMath.js";
import { extractBrand } from "./intentParser.js";

const CATEGORY_PROTOTYPES = {
  phones:
    "گوشی موبایل آیفون گلکسی سامسونگ شیائومی ردمی پوکو smartphone iphone galaxy",
  laptops:
    "لپتاپ لپ‌تاپ مک‌بوک نوت‌بوک اولترابوک دانشجویی macbook laptop notebook",
  tablets: "تبلت آیپد ایپد گلکسی تب شیائومی پد ipad tablet",
  audio:
    "هدفون هندزفری ایرفون ایرپاد ایرپادز بادز نویزکنسلینگ اسپیکر ساندبار airpods buds headphones",
  wearables: "ساعت هوشمند اپل واچ گلکسی واچ اسمارت واچ پوشیدنی apple watch",
  tv: "تلویزیون هوشمند qled oled تی وی smart tv",
  home: "خانه هوشمند جارو رباتیک تصفیه هوا هواپز لامپ",
  accessories: "لوازم جانبی شارژر پاوربانک کابل گارد کیبورد ماوس هاب",
  gaming: "گیمینگ کنسول دسته بازی gaming",
  cameras: "دوربین عکاسی لنز گیمبال",
  storage: "ssd هارد حافظه فلش nas",
  networking: "مودم روتر وای فای شبکه",
};

const BRAND_PROTOTYPES = {
  Apple: "اپل apple آیفون مک ایرپاد آیپد اپل واچ iphone macbook airpods ipad",
  Samsung: "سامسونگ samsung گلکسی galaxy بادز",
  Xiaomi: "شیائومی xiaomi ردمی redmi پوکو poco",
};

let prototypeCache = null;

async function loadPrototypes() {
  if (prototypeCache) return prototypeCache;
  const categories = {};
  for (const [key, text] of Object.entries(CATEGORY_PROTOTYPES)) {
    const { vector } = await embedQuery(text);
    categories[key] = vector;
  }
  const brands = {};
  for (const [key, text] of Object.entries(BRAND_PROTOTYPES)) {
    const { vector } = await embedQuery(text);
    brands[key] = vector;
  }
  prototypeCache = { categories, brands };
  return prototypeCache;
}

function bestMatch(qVec, map, minScore = 0.28, minMargin = 0.06) {
  let bestKey = null;
  let best = -1;
  let second = -1;
  for (const [key, vec] of Object.entries(map)) {
    if (!vec?.length || vec.length !== qVec.length) continue;
    const s = cosineSimilarity(qVec, vec);
    if (s > best) {
      second = best;
      best = s;
      bestKey = key;
    } else if (s > second) {
      second = s;
    }
  }
  if (best < minScore) return { key: null, score: best };
  if (second >= 0 && best - second < minMargin) {
    return { key: null, score: best, ambiguous: true };
  }
  return { key: bestKey, score: best };
}

/**
 * Enrich rule-based intent with semantic category/brand when missing.
 */
export async function enrichIntentSemantic(intent, rawQuery) {
  if (embedBackend() === "hash") {
    return { ...intent, source: intent.source || "rules" };
  }

  try {
    const prototypes = await loadPrototypes();
    const { vector: qVec } = await embedQuery(
      intent.rewrittenQuery || rawQuery
    );
    if (!qVec?.length) return intent;

    let category = intent.category;
    let brand = intent.brand || extractBrand(rawQuery);
    let categorySource = intent.categorySource || (category ? "rules" : null);
    const notes = [];

    if (!category) {
      const hit = bestMatch(qVec, prototypes.categories, 0.42, 0.07);
      if (hit.key) {
        category = hit.key;
        categorySource = "semantic";
        notes.push(`دسته معنایی «${label(category)}»`);
      }
    }

    if (!brand) {
      const hit = bestMatch(qVec, prototypes.brands, 0.45, 0.08);
      if (hit.key) brand = hit.key;
    }

    const keywords = [...(intent.keywords || [])];
    if (brand && !keywords.some((k) => String(k).includes(brand))) {
      keywords.push(brand);
    }

    const labelFa = label(category);
    let rewrittenQuery = intent.rewrittenQuery || rawQuery;
    // Only rewrite with lexical/UI category — semantic guesses must not poison retrieval
    if (category && categorySource !== "semantic" && labelFa && !rewrittenQuery.includes(labelFa)) {
      rewrittenQuery = `${rewrittenQuery} ${labelFa}`.trim();
    }
    if (brand && categorySource !== "semantic") {
      rewrittenQuery = `${rewrittenQuery} ${brand}`.trim();
    }

    let summary = intent.summary;
    if (!intent.category && category && categorySource === "semantic") {
      summary = `نتایج نزدیک به دسته «${labelFa}» هم در نظر گرفته شد.`;
    }

    return {
      ...intent,
      category: category || null,
      brand: brand || null,
      categorySource,
      keywords,
      rewrittenQuery,
      summary: summary || intent.summary,
      source:
        intent.source === "openai" || intent.source === "openai+rules"
          ? intent.source
          : "rules+semantic",
      semanticNotes: notes,
    };
  } catch (err) {
    console.warn("Semantic intent enrich failed:", err.message);
    return intent;
  }
}

function label(category) {
  return CATEGORY_META.find((c) => c.key === category)?.labelFa || category;
}

/** Reset prototype cache after embedding model switch */
export function clearSemanticIntentCache() {
  prototypeCache = null;
}
