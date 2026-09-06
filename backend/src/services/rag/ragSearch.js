import { serializeProductCard } from "../catalog/productDetail.js";
import { CATEGORY_META } from "../catalog/seed.js";
import { parseIntentLocal } from "./intentParser.js";
import { parseIntentOpenAI, openaiConfigured } from "./openaiClient.js";
import {
  embedQuery,
  embedBackend,
  activeEmbedModel,
} from "./embeddingService.js";
import { loadCatalogForSearch, vectorStoreMode } from "./vectorStore.js";
import { enrichIntentSemantic } from "./semanticIntent.js";
import { cosineSimilarity } from "./vectorMath.js";
import { listSearchableProducts } from "../catalog/catalogStore.js";

function labelFor(category) {
  return CATEGORY_META.find((c) => c.key === category)?.labelFa || category;
}

function serializeProduct(p, score = null) {
  return {
    ...serializeProductCard(p),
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

  if (openaiConfigured()) {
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
        category: local.category || llm.category,
        brand: local.brand || llm.brand,
        categorySource: local.category
          ? local.categorySource || "rules"
          : llm.category
            ? "openai"
            : null,
        maxPrice: llm.maxPrice ?? local.maxPrice,
        minPrice: llm.minPrice ?? local.minPrice,
        keywords:
          llm.keywords?.length > 0 ? llm.keywords : local.keywords,
        rewrittenQuery: llm.rewrittenQuery || local.rewrittenQuery,
        summary: llm.summary || local.summary,
        chips: enrichChips({
          category: local.category || llm.category,
          maxPrice: llm.maxPrice ?? local.maxPrice,
          minPrice: llm.minPrice ?? local.minPrice,
        }),
        source: "openai+rules",
      };
    } catch (err) {
      console.warn("OpenAI intent fallback to semantic rules:", err.message);
      return enrichIntentSemantic(
        { ...local, source: "rules-fallback" },
        rawQuery
      );
    }
  }

  // Local neural path: rules + semantic category/brand prototypes
  return enrichIntentSemantic(local, rawQuery);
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

  // Prefer embedding of enriched rewritten query when available
  const localIntent = parseIntentLocal(rawQuery, uiCategory || null);
  const intent = await resolveIntent(rawQuery, uiCategory || null);
  const embedResult = await embedQuery(
    intent.rewrittenQuery || localIntent.rewrittenQuery || rawQuery
  );

  const qVec = embedResult.vector;
  const model = embedResult.model;
  const degraded = Boolean(embedResult.degraded);

  const hardCategory =
    intent.category && intent.categorySource !== "semantic"
      ? intent.category
      : null;

  const catalogLoad = await loadCatalogForSearch(qVec, {
    limit: Math.max(limit * 4, 80),
    filter: hardCategory ? { category: hardCategory } : null,
    embeddingModel: activeEmbedModel(),
  });
  const storeBackend = catalogLoad.backend;
  let catalog = catalogLoad.rows;

  // Pre-scored from Qdrant ANN
  const fromAnn = storeBackend === "qdrant" && catalog.some((r) => r.score != null);

  // If query embedding fell back to a different model/dim, score by keywords only
  const dimsOk =
    fromAnn ||
    (catalog.length > 0 &&
      qVec?.length &&
      catalog[0].vector?.length === qVec.length);

  if (!dimsOk && !fromAnn) {
    const products = await listSearchableProducts();
    catalog = products.map((product) => ({ product, vector: null, score: null }));
  }

  let scored = catalog.map(({ product, vector, score: annScore }) => {
    let score = 0;
    if (fromAnn && annScore != null) score = annScore;
    else if (dimsOk && vector) score = cosineSimilarity(qVec, vector);
    return { product, score };
  });

  // If Qdrant pre-filtered by category and returned few hits, also load unfiltered ANN
  if (
    fromAnn &&
    hardCategory &&
    scored.length < Math.min(limit, 8)
  ) {
    const wider = await loadCatalogForSearch(qVec, {
      limit: Math.max(limit * 4, 80),
      embeddingModel: activeEmbedModel(),
    });
    if (wider.rows?.length) {
      catalog = wider.rows;
      scored = catalog.map(({ product, score: annScore }) => ({
        product,
        score: annScore ?? 0,
      }));
    }
  }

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

  // Brand soft boost (from rules or semantic enrich)
  const brandHint = intent.brand || null;
  if (brandHint) {
    scored = scored.map((row) => ({
      ...row,
      score:
        String(row.product.brand || "").toLowerCase() ===
        String(brandHint).toLowerCase()
          ? row.score + 0.1
          : row.score,
    }));
  }

  // Hard metadata filters — only lexical/UI category, not semantic guesses
  scored = scored.filter(({ product }) => {
    if (hardCategory && product.category !== hardCategory) return false;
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
        ({ product }) => !hardCategory || product.category === hardCategory
      )
      .map(({ product, vector, score: annScore }) => ({
        product,
        score:
          fromAnn && annScore != null
            ? annScore
            : dimsOk && vector
              ? cosineSimilarity(qVec, vector)
              : 0,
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

  let method = "rag+local-hash";
  const backend = embedBackend();
  if (openaiConfigured() && dimsOk && !degraded) method = "rag+openai-vector";
  else if (backend === "neural" && dimsOk && !degraded)
    method = "rag+local-neural";
  else if (openaiConfigured() || backend === "neural")
    method = "rag+hybrid-fallback";
  else method = "rag+local-hash";

  if (storeBackend === "qdrant" && dimsOk) {
    method = `${method}+qdrant`;
  }

  return {
    ok: true,
    query: rawQuery,
    total: products.length,
    products,
    interpretation: {
      ...intent,
      chips: enrichChips(intent),
      embeddingModel: model,
      vectorStore: storeBackend || vectorStoreMode(),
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
  const labelFa = intent.category
    ? labelFor(intent.category)
    : null;
  const brandBit = intent.brand ? ` از ${intent.brand}` : "";
  const base =
    intent.categorySource === "semantic"
      ? "مرتبط‌ترین کالاها از کاتالوگ بازیابی شدند."
      : intent.summary ||
        `نتایج ${labelFa ? `دسته «${labelFa}»` : "جست‌وجو"}${brandBit} آماده است.`;
  return `${base} نمونه نتایج: ${names}${products.length > 3 ? " و…" : ""}.`;
}
