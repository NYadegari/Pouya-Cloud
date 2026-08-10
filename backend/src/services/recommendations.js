import { prisma } from "../db.js";
import {
  extractBrand,
  extractCategory,
  extractKeywords,
} from "./intentParser.js";
import { CATEGORY_META } from "./seed.js";
import { normalize } from "./localEmbedder.js";
import { embedQuery, loadEmbeddedCatalog } from "./embeddingService.js";
import { cosineSimilarity } from "./vectorMath.js";

function labelFor(category) {
  return CATEGORY_META.find((c) => c.key === category)?.labelFa || category;
}

function serializeProduct(p) {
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
  };
}

function ownedBoost(p) {
  return (p.source === "owned" ? 2 : 0) + (p.inStock ? 1 : 0);
}

function productHaystack(p) {
  return normalize(
    `${p.title || ""} ${p.description || ""} ${p.brand || ""} ${p.category || ""}`
  );
}

function queryMatchScore(p, rawQuery) {
  const q = normalize(String(rawQuery || "").trim());
  if (!q) return 0;
  const hay = productHaystack(p);
  let s = 0;
  if (hay.includes(q)) s += 10;
  for (const t of extractKeywords(q)) {
    if (t.length < 2) continue;
    if (hay.includes(t)) s += 3;
    if (t.length >= 4) {
      const stem = t.slice(0, Math.max(3, t.length - 1));
      if (hay.includes(stem)) s += 1.5;
    }
  }
  const cat = extractCategory(q);
  if (cat && p.category === cat) s += 4;
  const brand = extractBrand(q);
  if (brand && normalize(p.brand || "") === normalize(brand)) s += 4;
  return s;
}

/** Exponential time decay — half-life ~36h */
function decayWeight(atMs, base = 1) {
  if (!atMs) return base * 0.6;
  const ageH = (Date.now() - atMs) / 3_600_000;
  return base * Math.exp(-ageH / 36);
}

function bump(map, key, weight) {
  if (!key) return;
  map.set(key, (map.get(key) || 0) + weight);
}

function topKeys(map, n = 5) {
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k]) => k);
}

function uniqueNewestFirst(items, keyFn) {
  const seen = new Set();
  const out = [];
  for (const item of items) {
    const k = keyFn(item);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(item);
  }
  return out;
}

function diversify(ranked, limit, maxPerCategory = 3, maxPerBrand = 2) {
  const out = [];
  const catC = new Map();
  const brandC = new Map();
  for (const row of ranked) {
    const cat = row.p.category || "_";
    const brand = row.p.brand || "_";
    if ((catC.get(cat) || 0) >= maxPerCategory) continue;
    if ((brandC.get(brand) || 0) >= maxPerBrand) continue;
    catC.set(cat, (catC.get(cat) || 0) + 1);
    brandC.set(brand, (brandC.get(brand) || 0) + 1);
    out.push(row);
    if (out.length >= limit) break;
  }
  if (out.length < limit) {
    const used = new Set(out.map((r) => r.p.id));
    for (const row of ranked) {
      if (used.has(row.p.id)) continue;
      out.push(row);
      if (out.length >= limit) break;
    }
  }
  return out;
}

/** Round-robin: each query/category gets guaranteed slots */
function roundRobinPick(buckets, limit) {
  const out = [];
  const used = new Set();
  let round = 0;
  while (out.length < limit && round < 20) {
    let added = false;
    for (const bucket of buckets) {
      const row = bucket.items[bucket.idx || 0];
      if (!row) continue;
      bucket.idx = (bucket.idx || 0) + 1;
      if (used.has(row.p.id)) continue;
      used.add(row.p.id);
      out.push(row);
      added = true;
      if (out.length >= limit) break;
    }
    if (!added) break;
    round += 1;
  }
  return out;
}

function productsForQuery(allProducts, q, meta = {}, limit = 6) {
  const brand = meta.brand || extractBrand(q);
  const cat = meta.category || extractCategory(q);
  return allProducts
    .map((p) => {
      let score = queryMatchScore(p, q);
      if (brand && p.brand === brand) score += 6;
      if (cat && p.category === cat) score += 4;
      return { p, score };
    })
    .filter((r) => r.score >= 2)
    .sort((a, b) => b.score - a.score || ownedBoost(b.p) - ownedBoost(a.p))
    .slice(0, limit);
}

function productsForCategory(allProducts, cat, scoreFn, limit = 6) {
  return allProducts
    .filter((p) => p.category === cat)
    .map((p) => ({ p, score: scoreFn(p) }))
    .sort((a, b) => b.score - a.score || ownedBoost(b.p) - ownedBoost(a.p))
    .slice(0, limit);
}

function productsForBrand(allProducts, brand, scoreFn, limit = 6) {
  return allProducts
    .filter((p) => p.brand === brand)
    .map((p) => ({ p, score: scoreFn(p) }))
    .sort((a, b) => b.score - a.score || ownedBoost(b.p) - ownedBoost(a.p))
    .slice(0, limit);
}

function similarToProduct(allProducts, seed, scoreFn, limit = 6) {
  if (!seed) return [];
  return allProducts
    .filter((p) => p.id !== seed.id)
    .map((p) => {
      let s = scoreFn(p);
      if (p.category === seed.category) s += 5;
      if (p.brand === seed.brand) s += 4;
      const hay = productHaystack(p);
      const seedHay = productHaystack(seed);
      for (const t of seedHay.split(" ").filter((w) => w.length > 3)) {
        if (hay.includes(t)) s += 0.8;
      }
      return { p, score: s };
    })
    .filter((r) => r.score > 1)
    .sort((a, b) => b.score - a.score || ownedBoost(b.p) - ownedBoost(a.p))
    .slice(0, limit);
}

/**
 * Build a rich personalized home feed from:
 * - structured client signals (searches, views, cart, categories)
 * - server behavior events + orders
 * - neural embedding similarity (optional boost)
 */
export async function buildHomeRecommendations({
  userId = null,
  sessionId = null,
  cartProductIds = [],
  clientSignals = null,
  // legacy flat params (still supported)
  clientQueries = [],
  clientSearchProductIds = [],
  clientHistoryIds = [],
  limit = 12,
} = {}) {
  const categoryScores = new Map();
  const brandScores = new Map();
  const productScores = new Map();
  const searchMeta = []; // { q, category, brands, at, productIds }
  const viewedProducts = []; // { productId, category, brand, title, at }
  const excludeIds = new Set(cartProductIds);

  // ── Structured client signals (richest source) ──
  const sig = clientSignals || {};
  for (const row of sig.searches || []) {
    const q = String(row.q || "").trim();
    if (!q) continue;
    const w = decayWeight(row.at, 5);
    const cat = row.category || extractCategory(q);
    const brands = row.brands?.length
      ? row.brands
      : [extractBrand(q)].filter(Boolean);
    searchMeta.push({
      q,
      category: cat,
      brands,
      at: row.at || Date.now(),
      productIds: row.productIds || [],
    });
    bump(categoryScores, cat, w * 1.2);
    for (const b of brands) bump(brandScores, b, w);
    for (const pid of (row.productIds || []).slice(0, 8)) {
      bump(productScores, pid, w * 0.9);
    }
  }

  for (const row of sig.views || []) {
    const w = decayWeight(row.at, 6);
    viewedProducts.push(row);
    bump(productScores, row.productId, w);
    bump(categoryScores, row.category, w * 1.1);
    bump(brandScores, row.brand, w);
  }

  for (const row of sig.cartAdds || []) {
    const w = decayWeight(row.at, 8);
    bump(productScores, row.productId, w);
    bump(categoryScores, row.category, w * 1.2);
    bump(brandScores, row.brand, w * 1.1);
    excludeIds.add(row.productId);
  }

  for (const row of sig.categories || []) {
    const w = decayWeight(row.at, 4);
    bump(categoryScores, row.category, w);
  }

  // Legacy flat client params
  for (let i = 0; i < clientQueries.length; i++) {
    const q = String(clientQueries[i] || "").trim();
    if (!q) continue;
    const w = decayWeight(null, 4 - i * 0.2);
    searchMeta.push({
      q,
      category: extractCategory(q),
      brands: [extractBrand(q)].filter(Boolean),
      at: Date.now() - i * 60_000,
      productIds: [],
    });
    bump(categoryScores, extractCategory(q), w);
    bump(brandScores, extractBrand(q), w * 0.9);
  }
  clientSearchProductIds.forEach((pid, i) => {
    bump(productScores, pid, decayWeight(null, 3.5 - i * 0.1));
  });
  clientHistoryIds.forEach((pid, i) => {
    bump(productScores, pid, decayWeight(null, 3 - i * 0.1));
  });

  // ── Server events ──
  const eventWhere = userId
    ? { OR: [{ userId }, ...(sessionId ? [{ sessionHint: sessionId }] : [])] }
    : sessionId
      ? { sessionHint: sessionId }
      : null;

  const events = eventWhere
    ? await prisma.behaviorEvent.findMany({
        where: {
          AND: [
            eventWhere,
            {
              type: {
                in: [
                  "smart_search",
                  "search",
                  "product_viewed",
                  "add_to_cart",
                  "order_placed",
                  "category_browse",
                ],
              },
            },
          ],
        },
        orderBy: { occurredAt: "desc" },
        take: 150,
      })
    : [];

  for (const ev of events) {
    let payload = {};
    try {
      payload = JSON.parse(ev.payload || "{}");
    } catch {
      payload = {};
    }
    const at = ev.occurredAt?.getTime?.() || Date.now();
    const w = decayWeight(at, 1);

    if (ev.type === "smart_search" || ev.type === "search") {
      const q = String(payload.q || "").trim();
      if (!q) continue;
      const cat = payload.category || extractCategory(q);
      const brands = payload.brands?.length
        ? payload.brands
        : [extractBrand(q)].filter(Boolean);
      searchMeta.push({
        q,
        category: cat,
        brands,
        at,
        productIds: payload.productIds || [],
      });
      bump(categoryScores, cat, w * 4);
      for (const b of brands) bump(brandScores, b, w * 3.5);
      for (const pid of (payload.productIds || []).slice(0, 6)) {
        bump(productScores, pid, w * 3);
      }
    }

    if (ev.type === "product_viewed" || ev.type === "add_to_cart") {
      const base = ev.type === "add_to_cart" ? 5 : 4;
      bump(productScores, payload.productId, w * base);
      bump(categoryScores, payload.category, w * 3);
      bump(brandScores, payload.brand, w * 3);
      viewedProducts.push({
        productId: payload.productId,
        category: payload.category,
        brand: payload.brand,
        title: payload.title || payload.slug,
        at,
      });
      if (ev.type === "add_to_cart") excludeIds.add(payload.productId);
    }

    if (ev.type === "category_browse") {
      bump(categoryScores, payload.category, w * 3.5);
    }

    if (ev.type === "order_placed") {
      for (const pid of payload.productIds || []) {
        bump(productScores, pid, w * 5);
        excludeIds.add(pid);
      }
      bump(categoryScores, payload.category, w * 4);
      bump(brandScores, payload.brand, w * 4);
    }
  }

  const orders = userId
    ? await prisma.order.findMany({
        where: { userId, status: { not: "cancelled" } },
        orderBy: { createdAt: "desc" },
        take: 15,
      })
    : [];

  for (const order of orders) {
    let items = [];
    try {
      items = JSON.parse(order.items || "[]");
    } catch {
      items = [];
    }
    const at = order.createdAt?.getTime?.() || Date.now();
    const w = decayWeight(at, 1.2);
    for (const line of items) {
      bump(productScores, line.productId, w * 5);
      bump(categoryScores, line.category, w * 4);
      bump(brandScores, line.brand, w * 4);
      excludeIds.add(line.productId);
    }
  }

  // Resolve product metadata for scored ids
  const allProducts = await prisma.product.findMany();
  const byId = Object.fromEntries(allProducts.map((p) => [p.id, p]));

  for (const pid of [
    ...cartProductIds,
    ...[...productScores.keys()],
  ]) {
    const p = byId[pid];
    if (!p) continue;
    const ps = productScores.get(pid) || 0;
    bump(categoryScores, p.category, ps * 0.15);
    bump(brandScores, p.brand, ps * 0.12);
    if (cartProductIds.includes(pid)) excludeIds.add(pid);
  }

  // Newest-first unique searches (preserve ALL distinct queries)
  const orderedSearches = uniqueNewestFirst(
    [...searchMeta].sort((a, b) => (b.at || 0) - (a.at || 0)),
    (s) => s.q
  ).slice(0, 8);

  const topCategories = topKeys(categoryScores, 6);
  const topBrands = topKeys(brandScores, 6);

  // Neural boost: embed blend of recent activity
  const neuralScores = new Map();
  const embedTexts = [
    ...orderedSearches.slice(0, 4).map((s) => s.q),
    ...viewedProducts.slice(0, 3).map((v) => v.title).filter(Boolean),
    ...topCategories.map((c) => labelFor(c)),
    ...topBrands,
  ].filter(Boolean);

  if (embedTexts.length) {
    try {
      const blend = embedTexts.join(" | ");
      const { vector: qVec } = await embedQuery(blend);
      const catalog = await loadEmbeddedCatalog();
      if (qVec?.length && catalog.length) {
        for (const { product, vector } of catalog) {
          if (!vector || vector.length !== qVec.length) continue;
          const sim = cosineSimilarity(qVec, vector);
          if (sim > 0.2) neuralScores.set(product.id, sim);
        }
      }
    } catch {
      /* neural optional */
    }
  }

  function scoreProduct(p) {
    let s = ownedBoost(p) * 0.2;

    for (const sr of orderedSearches) {
      const w = decayWeight(sr.at, 1);
      s += queryMatchScore(p, sr.q) * w * 0.7;
      if (sr.category && p.category === sr.category) s += 2 * w;
      if (sr.brands?.includes(p.brand)) s += 2.5 * w;
      if (sr.productIds?.includes(p.id)) s += 4 * w;
    }

    const catS = categoryScores.get(p.category) || 0;
    if (catS > 0) s += 1.5 + Math.min(catS, 50) * 0.14;

    const brandS = brandScores.get(p.brand) || 0;
    if (brandS > 0) s += 1.2 + Math.min(brandS, 40) * 0.12;

    const prodS = productScores.get(p.id) || 0;
    if (prodS > 0) s += 2 + Math.min(prodS, 30) * 0.3;

    const neural = neuralScores.get(p.id) || 0;
    if (neural > 0) s += neural * 8;

    if (excludeIds.has(p.id) && cartProductIds.includes(p.id)) s -= 6;
    return s;
  }

  const ranked = allProducts
    .map((p) => ({ p, score: scoreProduct(p) }))
    .sort((a, b) => b.score - a.score || ownedBoost(b.p) - ownedBoost(a.p));

  const trending = [...allProducts]
    .sort((a, b) => ownedBoost(b) - ownedBoost(a) || b.createdAt - a.createdAt)
    .slice(0, limit)
    .map(serializeProduct);

  // ── Build sections ──
  const sections = [];
  const usedSectionIds = new Set();

  // 1) Recently viewed + similar
  const recentViewRows = uniqueNewestFirst(
    viewedProducts.sort((a, b) => (b.at || 0) - (a.at || 0)),
    (v) => v.productId
  ).slice(0, 3);

  if (recentViewRows.length) {
    const viewProducts = [];
    const seen = new Set();
    for (const v of recentViewRows) {
      const seed = byId[v.productId];
      if (seed && !seen.has(seed.id)) {
        seen.add(seed.id);
        viewProducts.push({ p: seed, score: scoreProduct(seed) });
      }
      for (const row of similarToProduct(
        allProducts,
        seed,
        scoreProduct,
        4
      )) {
        if (seen.has(row.p.id)) continue;
        seen.add(row.p.id);
        viewProducts.push(row);
        if (viewProducts.length >= 9) break;
      }
      if (viewProducts.length >= 9) break;
    }
    if (viewProducts.length) {
      sections.push({
        key: "recent_views",
        title: "ادامهٔ بازدیدهای شما",
        subtitle: "بر اساس محصولاتی که اخیراً دیده‌اید",
        products: viewProducts
          .slice(0, 9)
          .map((r) => serializeProduct(r.p)),
      });
    }
  }

  // 2) One section per recent search (guaranteed visibility)
  for (let i = 0; i < orderedSearches.length && i < 5; i++) {
    const sr = orderedSearches[i];
    const rows = productsForQuery(allProducts, sr.q, sr, 6);
    if (!rows.length) continue;
    const key = `search_${i}_${sr.q.slice(0, 20)}`;
    if (usedSectionIds.has(key)) continue;
    usedSectionIds.add(key);
    sections.push({
      key,
      title: `مرتبط با «${sr.q}»`,
      subtitle: sr.category
        ? `دسته ${labelFor(sr.category)}${sr.brands?.[0] ? ` · ${sr.brands[0]}` : ""}`
        : "از جست‌وجوی اخیر شما",
      products: rows.map((r) => serializeProduct(r.p)),
    });
  }

  // 3) Category sections (top affinities)
  for (const cat of topCategories.slice(0, 4)) {
    const rows = productsForCategory(allProducts, cat, scoreProduct, 6);
    if (!rows.length) continue;
    const key = `cat_${cat}`;
    if (usedSectionIds.has(key)) continue;
    usedSectionIds.add(key);
    sections.push({
      key,
      title: `پیشنهاد در «${labelFor(cat)}»`,
      subtitle: "بر اساس جست‌وجو، بازدید و علاقه‌مندی شما",
      products: rows.map((r) => serializeProduct(r.p)),
    });
  }

  // 4) Brand sections
  for (const brand of topBrands.slice(0, 3)) {
    const rows = productsForBrand(allProducts, brand, scoreProduct, 6);
    if (!rows.length) continue;
    const key = `brand_${brand}`;
    if (usedSectionIds.has(key)) continue;
    usedSectionIds.add(key);
    sections.push({
      key,
      title: `بیشتر از ${brand}`,
      subtitle: "برندهایی که اخیراً دنبال کرده‌اید",
      products: rows.map((r) => serializeProduct(r.p)),
    });
  }

  // 5) Main "for you" — round-robin across searches + categories
  const buckets = [
    ...orderedSearches.map((sr) => ({
      items: productsForQuery(allProducts, sr.q, sr, 12),
      idx: 0,
    })),
    ...topCategories.slice(0, 4).map((cat) => ({
      items: productsForCategory(allProducts, cat, scoreProduct, 12),
      idx: 0,
    })),
  ].filter((b) => b.items.length);

  let forYou = roundRobinPick(buckets, limit);
  if (forYou.length < limit) {
    const used = new Set(forYou.map((r) => r.p.id));
    forYou = [
      ...forYou,
      ...diversify(
        ranked.filter((r) => r.score > 0.5 && !used.has(r.p.id)),
        limit - forYou.length,
        3,
        2
      ),
    ];
  }

  const recentQueries = orderedSearches.map((s) => s.q);

  const hasSignal =
    orderedSearches.length > 0 ||
    viewedProducts.length > 0 ||
    topCategories.length > 0 ||
    topBrands.length > 0 ||
    cartProductIds.length > 0 ||
    events.length > 0 ||
    orders.length > 0;

  const reasons = [];
  if (viewedProducts.length)
    reasons.push(`${viewedProducts.length} بازدید اخیر`);
  if (orderedSearches.length > 1)
    reasons.push(`${orderedSearches.length} جست‌وجوی متفاوت`);
  else if (orderedSearches[0])
    reasons.push(`جست‌وجو: «${orderedSearches[0].q}»`);
  for (const cat of topCategories.slice(0, 3)) {
    reasons.push(labelFor(cat));
  }
  for (const b of topBrands.slice(0, 2)) reasons.push(b);
  if (cartProductIds.length) reasons.push("سبد خرید");

  return {
    authenticated: Boolean(userId),
    personalized: hasSignal,
    reasons: [...new Set(reasons)].slice(0, 8),
    recentQueries,
    affinity: {
      categories: topCategories.map((key) => ({
        key,
        label: labelFor(key),
        score: Math.round((categoryScores.get(key) || 0) * 10) / 10,
      })),
      brands: topBrands.map((b) => ({
        key: b,
        score: Math.round((brandScores.get(b) || 0) * 10) / 10,
      })),
    },
    sections: [
      {
        key: "for_you",
        title: hasSignal
          ? "پیشنهادهای شخصی‌سازی‌شده برای شما"
          : "پیشنهادهای شروع",
        subtitle: hasSignal
          ? reasons.slice(0, 5).join(" · ")
          : "با جست‌وجو، بازدید و سبد خرید، پیشنهادها دقیق‌تر می‌شوند.",
        products: forYou.length
          ? forYou.map((r) => serializeProduct(r.p))
          : trending.slice(0, limit),
      },
      ...sections,
      {
        key: "trending",
        title: "پربازدید و موجودی خودی",
        subtitle: "کالاهای آماده سفارش از کاتالوگ پویا کلود",
        products: trending,
      },
    ],
  };
}
