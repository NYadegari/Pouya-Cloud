import { prisma } from "../db.js";
import {
  extractBrand,
  extractCategory,
  extractKeywords,
} from "./intentParser.js";
import { CATEGORY_META } from "./seed.js";
import { normalize } from "./localEmbedder.js";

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

/** Score how well a product matches a free-text search query */
function queryMatchScore(p, rawQuery) {
  const q = normalize(String(rawQuery || "").trim());
  if (!q) return 0;
  const hay = productHaystack(p);
  let s = 0;

  if (hay.includes(q)) s += 8;

  const tokens = extractKeywords(q);
  for (const t of tokens) {
    if (t.length < 2) continue;
    if (hay.includes(t)) s += 2.5;
    // soft stem: ایرپادز ↔ ایرپاد
    if (t.length >= 4) {
      const stem = t.slice(0, Math.max(3, t.length - 1));
      if (hay.includes(stem)) s += 1.2;
    }
  }

  const cat = extractCategory(q);
  if (cat && p.category === cat) s += 3;

  const brand = extractBrand(q);
  if (brand && normalize(p.brand || "") === normalize(brand)) s += 3;

  return s;
}

/**
 * Build personalized + fallback home sections from:
 * - BehaviorEvents (search, views, cart adds)
 * - past Orders (line items → category/brand)
 * - optional current cart product ids from client
 * - optional recent search queries / hit ids from client (like cartIds)
 */
export async function buildHomeRecommendations({
  userId = null,
  sessionId = null,
  cartProductIds = [],
  clientQueries = [],
  clientSearchProductIds = [],
  limit = 12,
} = {}) {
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
                ],
              },
            },
          ],
        },
        orderBy: { occurredAt: "desc" },
        take: 80,
      })
    : [];

  const orders = userId
    ? await prisma.order.findMany({
        where: { userId, status: { not: "cancelled" } },
        orderBy: { createdAt: "desc" },
        take: 20,
      })
    : [];

  const categoryScores = new Map();
  const brandScores = new Map();
  const productScores = new Map();
  const recentQueries = [];
  const excludeIds = new Set();

  function bump(map, key, weight) {
    if (!key) return;
    map.set(key, (map.get(key) || 0) + weight);
  }

  // Client-side recent searches (same reliability as cartIds)
  for (const q of clientQueries) {
    const query = String(q || "").trim();
    if (!query) continue;
    recentQueries.push(query);
    bump(categoryScores, extractCategory(query), 5);
    bump(brandScores, extractBrand(query), 4);
  }
  for (const pid of clientSearchProductIds) {
    bump(productScores, pid, 6);
  }

  for (const ev of events) {
    let payload = {};
    try {
      payload = JSON.parse(ev.payload || "{}");
    } catch {
      payload = {};
    }

    if (ev.type === "smart_search" || ev.type === "search") {
      const q = String(payload.q || "").trim();
      if (q) recentQueries.push(q);
      const cat = payload.category || extractCategory(q);
      const brand = payload.brand || extractBrand(q);
      bump(categoryScores, cat, 5);
      bump(brandScores, brand, 4);
      const hitIds = Array.isArray(payload.productIds)
        ? payload.productIds
        : [];
      for (const pid of hitIds.slice(0, 12)) {
        bump(productScores, pid, 5);
      }
      const brands = Array.isArray(payload.brands) ? payload.brands : [];
      for (const b of brands) bump(brandScores, b, 2);
    }

    if (ev.type === "product_viewed" || ev.type === "add_to_cart") {
      const pid = payload.productId;
      if (pid) {
        bump(productScores, pid, ev.type === "add_to_cart" ? 5 : 3);
        excludeIds.add(pid);
      }
      bump(categoryScores, payload.category, 2);
      bump(brandScores, payload.brand, 2);
    }

    if (ev.type === "order_placed") {
      const ids = Array.isArray(payload.productIds) ? payload.productIds : [];
      for (const pid of ids) {
        bump(productScores, pid, 4);
        excludeIds.add(pid);
      }
      bump(categoryScores, payload.category, 3);
      bump(brandScores, payload.brand, 3);
    }
  }

  for (const order of orders) {
    let items = [];
    try {
      items = JSON.parse(order.items || "[]");
    } catch {
      items = [];
    }
    for (const line of items) {
      if (line.productId) {
        bump(productScores, line.productId, 4);
        excludeIds.add(line.productId);
      }
      bump(categoryScores, line.category, 3);
      bump(brandScores, line.brand, 3);
    }
  }

  // Resolve categories/brands from ordered & cart & search-hit products
  const seedIds = [
    ...cartProductIds,
    ...clientSearchProductIds,
    ...[...productScores.keys()],
  ].filter(Boolean);
  const uniqueSeedIds = [...new Set(seedIds)];
  if (uniqueSeedIds.length) {
    const seeds = await prisma.product.findMany({
      where: { id: { in: uniqueSeedIds } },
      select: { id: true, category: true, brand: true },
    });
    for (const p of seeds) {
      const w = cartProductIds.includes(p.id)
        ? 4
        : productScores.has(p.id)
          ? 3
          : 2;
      bump(categoryScores, p.category, w);
      bump(brandScores, p.brand, w);
      if (cartProductIds.includes(p.id)) excludeIds.add(p.id);
    }
  }

  const uniqueQueries = [...new Set(recentQueries)].slice(0, 5);
  const topCategories = [...categoryScores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([k]) => k);
  const topBrands = [...brandScores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([k]) => k);

  const allProducts = await prisma.product.findMany();

  function scoreProduct(p) {
    let s = ownedBoost(p) * 0.15;

    // Direct text match against recent searches (main fix vs cart-only path)
    for (let i = 0; i < uniqueQueries.length; i++) {
      const recency = 1.4 - i * 0.15;
      s += queryMatchScore(p, uniqueQueries[i]) * recency;
    }

    if (topCategories.includes(p.category)) {
      s += 2.2 + (categoryScores.get(p.category) || 0) * 0.08;
    }
    if (topBrands.includes(p.brand)) {
      s += 1.6 + (brandScores.get(p.brand) || 0) * 0.06;
    }
    if (productScores.has(p.id)) {
      s += 4 + (productScores.get(p.id) || 0) * 0.35;
    }
    if (excludeIds.has(p.id) && cartProductIds.includes(p.id)) {
      s -= 5;
    }
    return s;
  }

  const ranked = allProducts
    .map((p) => ({ p, score: scoreProduct(p) }))
    .sort((a, b) => b.score - a.score || ownedBoost(b.p) - ownedBoost(a.p));

  const personalized = ranked
    .filter((row) => row.score > 0.5)
    .slice(0, limit)
    .map((row) => serializeProduct(row.p));

  const trending = [...allProducts]
    .sort((a, b) => ownedBoost(b) - ownedBoost(a) || b.createdAt - a.createdAt)
    .slice(0, limit)
    .map(serializeProduct);

  // Section built purely from latest search text + hit ids
  let fromSearch = [];
  if (uniqueQueries.length) {
    fromSearch = ranked
      .filter((row) => {
        const qScore = uniqueQueries.reduce(
          (n, q, i) => n + queryMatchScore(row.p, q) * (1.3 - i * 0.1),
          0
        );
        return qScore >= 2.5 || productScores.has(row.p.id);
      })
      .slice(0, Math.min(8, limit))
      .map((row) => serializeProduct(row.p));
  }

  let becauseYouSearched = [];
  if (topCategories[0]) {
    becauseYouSearched = allProducts
      .filter((p) => p.category === topCategories[0])
      .sort((a, b) => ownedBoost(b) - ownedBoost(a))
      .slice(0, Math.min(8, limit))
      .map(serializeProduct);
  }

  const hasSignal =
    uniqueQueries.length > 0 ||
    topCategories.length > 0 ||
    topBrands.length > 0 ||
    cartProductIds.length > 0 ||
    clientSearchProductIds.length > 0 ||
    orders.length > 0 ||
    events.length > 0;

  const reasons = [];
  if (uniqueQueries[0]) reasons.push(`جست‌وجوی اخیر: «${uniqueQueries[0]}»`);
  if (topCategories[0]) {
    reasons.push(`علاقه به دسته «${labelFor(topCategories[0])}»`);
  }
  if (topBrands[0]) reasons.push(`برندهای پرتکرار مثل ${topBrands[0]}`);
  if (cartProductIds.length) reasons.push("اقلام سبد خرید");
  if (orders.length) reasons.push("سفارش‌های قبلی");

  return {
    authenticated: Boolean(userId),
    personalized: hasSignal,
    reasons,
    recentQueries: uniqueQueries,
    affinity: {
      categories: topCategories.map((key) => ({
        key,
        label: labelFor(key),
        score: categoryScores.get(key),
      })),
      brands: topBrands,
    },
    sections: [
      {
        key: "for_you",
        title: hasSignal
          ? "پیشنهادهای شخصی‌سازی‌شده برای شما"
          : "پیشنهادهای شروع",
        subtitle: hasSignal
          ? reasons.slice(0, 3).join(" · ")
          : "با جست‌وجو، افزودن به سبد و سفارش، پیشنهادها دقیق‌تر می‌شوند.",
        products: personalized.length ? personalized : trending.slice(0, limit),
      },
      ...(fromSearch.length
        ? [
            {
              key: "from_search",
              title: uniqueQueries[0]
                ? `مرتبط با جست‌وجوی «${uniqueQueries[0]}»`
                : "مرتبط با جست‌وجوهای اخیر",
              subtitle: "بر اساس متن جست‌وجو و نتایجی که اخیراً دیده‌اید",
              products: fromSearch,
            },
          ]
        : []),
      ...(becauseYouSearched.length && !fromSearch.length
        ? [
            {
              key: "affinity_category",
              title: `بیشتر در «${labelFor(topCategories[0])}»`,
              subtitle: "بر اساس رفتار و جست‌وجوهای اخیر شما",
              products: becauseYouSearched,
            },
          ]
        : []),
      {
        key: "trending",
        title: "پربازدید و موجودی خودی",
        subtitle: "کالاهای آماده سفارش از کاتالوگ پویا کلود",
        products: trending,
      },
    ],
  };
}
