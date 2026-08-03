import { CATEGORY_META } from "./seed.js";
import { parseIntentLocal } from "./intentParser.js";
import { parseIntentOpenAI, openaiConfigured } from "./openaiClient.js";
import {
  embedQuery,
  loadEmbeddedCatalog,
} from "./embeddingService.js";
import { cosineSimilarity } from "./vectorMath.js";
import { prisma } from "../db.js";

function labelFor(category) {
  return CATEGORY_META.find((c) => c.key === category)?.labelFa || category;
}

function serializeProduct(p, score = null) {
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    description: p.description,
    price: p.price,
    currency: p.currency,
    inStock: p.inStock,
    imageUrl: p.imageUrl,
    source: p.source,
    category: p.category,
    categoryLabel: labelFor(p.category),
    brand: p.brand,
    score: score == null ? undefined : Math.round(score * 1000) / 1000,
  };
}

function ownedRank(p) {
  if (p.source === "owned" && p.inStock) return 0;
  if (p.source === "owned") return 1;
  return 2;
}

function enrichChips(intent) {
  if (intent.chips) return intent.chips;
  const chips = [];
  if (intent.category) {
    chips.push({
      type: "category",
      value: intent.category,
      label: labelFor(intent.category),
    });
  }
  if (intent.maxPrice != null) {
    chips.push({
      type: "maxPrice",
      value: intent.maxPrice,
      label: `تا ${Number(intent.maxPrice).toLocaleString("fa-IR")} تومان`,
    });
  }
  if (intent.minPrice != null) {
    chips.push({
      type: "minPrice",
      value: intent.minPrice,
      label: `از ${Number(intent.minPrice).toLocaleString("fa-IR")} تومان`,
    });
  }
  return chips;
}

async function resolveIntent(rawQuery, uiCategory) {
  const local = parseIntentLocal(rawQuery, uiCategory);
  if (!openaiConfigured()) return local;

  // GapGPT chat is often slow; keep search snappy with local intent first.
  // Optional LLM enrichment only if it returns within a short window.
  const enrichMs = Number(process.env.OPENAI_CHAT_TIMEOUT_MS || 4000);
  try {
    const llm = await Promise.race([
      parseIntentOpenAI(rawQuery, uiCategory),
      new Promise((_, reject) =>
        setTimeout(() => {
          const err = new Error("intent timeout");
          err.code = "TIMEOUT";
          reject(err);
        }, enrichMs)
      ),
    ]);
    return {
      ...local,
      ...llm,
      category: llm.category || local.category,
      maxPrice: llm.maxPrice ?? local.maxPrice,
      minPrice: llm.minPrice ?? local.minPrice,
      keywords:
        llm.keywords?.length > 0 ? llm.keywords : local.keywords,
      rewrittenQuery: llm.rewrittenQuery || local.rewrittenQuery,
      summary: llm.summary || local.summary,
      chips: enrichChips({
        category: llm.category || local.category,
        maxPrice: llm.maxPrice ?? local.maxPrice,
        minPrice: llm.minPrice ?? local.minPrice,
      }),
      source: "openai+rules",
    };
  } catch (err) {
    console.warn("OpenAI intent fallback to rules:", err.message);
    return { ...local, source: "rules-fallback" };
  }
}

/**
 * RAG smart search:
 * 1) Intent (LLM or rules)
 * 2) Embed rewritten query
 * 3) Vector similarity over catalog
 * 4) Metadata filters (price, category)
 * 5) Business re-rank (owned in-stock first)
 * 6) Short Persian answer grounded in retrieved products
 */
export async function ragSearch({
  query,
  category: uiCategory = null,
  limit = 24,
  minScore = 0.05,
} = {}) {
  const rawQuery = String(query || "").trim();
  if (!rawQuery) {
    return {
      ok: true,
      query: rawQuery,
      products: [],
      interpretation: null,
      answer: null,
      method: "rag+vector",
    };
  }

  // Local intent is instant; LLM enrich + embed in parallel with short caps
  const localIntent = parseIntentLocal(rawQuery, uiCategory || null);
  const [intent, embedResult] = await Promise.all([
    resolveIntent(rawQuery, uiCategory || null),
    embedQuery(localIntent.rewrittenQuery || rawQuery),
  ]);

  const qVec = embedResult.vector;
  const model = embedResult.model;
  const degraded = Boolean(embedResult.degraded);
  let catalog = await loadEmbeddedCatalog();

  // If query embedding fell back to a different model/dim, score by keywords only
  const dimsOk =
    catalog.length > 0 &&
    qVec?.length &&
    catalog[0].vector?.length === qVec.length;

  if (!dimsOk) {
    const products = await prisma.product.findMany();
    catalog = products.map((product) => ({ product, vector: null }));
  }

  let scored = catalog.map(({ product, vector }) => {
    let score = 0;
    if (dimsOk && vector) score = cosineSimilarity(qVec, vector);
    return { product, score };
  });

  // Soft category boost before hard filter if category inferred
  if (intent.category) {
    scored = scored.map((row) => ({
      ...row,
      score:
        row.product.category === intent.category
          ? row.score + 0.12
          : row.score,
    }));
  }

  // Keyword soft boost
  if (intent.keywords?.length) {
    scored = scored.map((row) => {
      const hay = `${row.product.title} ${row.product.description} ${row.product.brand}`.toLowerCase();
      let bonus = 0;
      for (const kw of intent.keywords) {
        if (hay.includes(String(kw).toLowerCase())) bonus += 0.04;
      }
      return { ...row, score: row.score + bonus };
    });
  }

  // Hard metadata filters
  scored = scored.filter(({ product }) => {
    if (intent.category && product.category !== intent.category) return false;
    if (intent.maxPrice != null && product.price > intent.maxPrice) return false;
    if (intent.minPrice != null && product.price < intent.minPrice) return false;
    return true;
  });

  scored.sort((a, b) => {
    const byBiz = ownedRank(a.product) - ownedRank(b.product);
    if (byBiz !== 0) return byBiz;
    return b.score - a.score;
  });

  // If filters wiped everything, relax price only once (keep category)
  if (!scored.length && (intent.maxPrice != null || intent.minPrice != null)) {
    const relaxed = catalog
      .filter(
        ({ product }) =>
          !intent.category || product.category === intent.category
      )
      .map(({ product, vector }) => ({
        product,
        score: dimsOk && vector ? cosineSimilarity(qVec, vector) : 0,
      }))
      .sort((a, b) => b.score - a.score);
    scored = relaxed;
    intent.relaxed = "price";
    intent.summary =
      (intent.summary || "") +
      " هیچ کالایی دقیقاً در بودجه نبود؛ نزدیک‌ترین گزینه‌های همان دسته نمایش داده شد.";
  }

  const top = scored
    .filter((r) => r.score >= minScore || intent.category || intent.keywords?.length)
    .slice(0, Math.min(limit, 60));

  const products = top.map((r) => serializeProduct(r.product, r.score));
  const answer = buildRagAnswer(intent, products);

  let method = "rag+local-vector";
  if (openaiConfigured() && dimsOk && !degraded) method = "rag+openai-vector";
  else if (openaiConfigured()) method = "rag+hybrid-fallback";

  return {
    ok: true,
    query: rawQuery,
    total: products.length,
    products,
    interpretation: {
      ...intent,
      chips: enrichChips(intent),
      embeddingModel: model,
      degraded: degraded || !dimsOk || undefined,
    },
    answer,
    method,
  };
}

function buildRagAnswer(intent, products) {
  if (!products.length) {
    return (
      intent.summary ||
      "با این توضیح محصولی پیدا نشد. بودجه یا دسته را کمی بازتر امتحان کنید."
    );
  }
  const names = products
    .slice(0, 3)
    .map((p) => `«${p.title}»`)
    .join("، ");
  const base =
    intent.summary ||
    "بر اساس جملهٔ شما، مرتبط‌ترین کالاها از کاتالوگ بازیابی شدند.";
  return `${base} نمونه نتایج: ${names}${products.length > 3 ? " و…" : ""}.`;
}
