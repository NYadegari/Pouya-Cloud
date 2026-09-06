import { Router } from "express";
import { CATEGORY_META } from "../services/catalog/seed.js";
import {
  listSearchableProducts,
  findSearchableProduct,
} from "../services/catalog/catalogStore.js";
import { ragSearch } from "../services/rag/ragSearch.js";
import {
  serializeProductCard,
  serializeProductDetail,
  labelFor,
} from "../services/catalog/productDetail.js";
import { sellersByIds } from "../services/staff/demoMarketplace.js";

const router = Router();

/** Owned-in-stock first, then other owned, then external */
function ownedFirst(a, b) {
  const rank = (p) => {
    if (p.source === "owned" && p.inStock) return 0;
    if (p.source === "owned") return 1;
    return 2;
  };
  return rank(a) - rank(b) || a.title.localeCompare(b.title, "fa");
}

/** Public category list with counts */
router.get("/categories", async (_req, res, next) => {
  try {
    const all = await listSearchableProducts();
    const countByKey = {};
    for (const p of all) {
      const key = p.category || "other";
      countByKey[key] = (countByKey[key] || 0) + 1;
    }

    const categories = CATEGORY_META.map((c) => ({
      key: c.key,
      label: c.labelFa,
      count: countByKey[c.key] || 0,
    })).filter((c) => c.count > 0);

    res.json({ ok: true, categories });
  } catch (err) {
    next(err);
  }
});

/** Public browse */
router.get("/browse", async (req, res, next) => {
  try {
    const category = req.query.category ? String(req.query.category) : null;
    const limit = Math.min(Number(req.query.limit) || 200, 240);

    const products = await listSearchableProducts({
      category,
      take: limit,
    });
    products.sort(ownedFirst);
    const sellerMap = await sellersByIds(products.map((p) => p.sellerId));

    res.json({
      ok: true,
      category,
      categoryLabel: category ? labelFor(category) : null,
      total: products.length,
      products: products.map((p) => {
        const s = p.sellerId ? sellerMap.get(p.sellerId) : null;
        return serializeProductCard(p, {
          seller: s ? { id: s.id, name: s.name, slug: s.slug } : null,
        });
      }),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Natural-language RAG + vector search
 * GET /api/catalog/smart-search?q=...&category=&limit=
 */
router.get("/smart-search", async (req, res, next) => {
  try {
    const q = String(req.query.q || "").trim();
    const category = req.query.category ? String(req.query.category) : null;
    const limit = Math.min(Number(req.query.limit) || 24, 60);
    const result = await ragSearch({ query: q, category, limit });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

/** Public keyword search — default mode=smart (RAG); mode=keyword for exact contains */
router.get("/search", async (req, res, next) => {
  try {
    const q = String(req.query.q || "").trim();
    const category = req.query.category ? String(req.query.category) : null;
    const limit = Math.min(Number(req.query.limit) || 100, 200);
    const mode = String(req.query.mode || "smart").toLowerCase();

    if (mode !== "keyword" && q) {
      const result = await ragSearch({ query: q, category, limit });
      return res.json(result);
    }

    if (!q && !category) {
      return res.json({ ok: true, query: q, category, products: [] });
    }

    const products = await listSearchableProducts({
      category,
      q: q || undefined,
      take: limit,
    });
    products.sort(ownedFirst);
    res.json({
      ok: true,
      query: q,
      category,
      categoryLabel: category ? labelFor(category) : null,
      total: products.length,
      products: products.map(serializeProductCard),
      method: "keyword",
    });
  } catch (err) {
    next(err);
  }
});

/** Public PDP by id or slug — includes similar + external/OOS fallbacks */
router.get("/products/:idOrSlug", async (req, res, next) => {
  try {
    const key = req.params.idOrSlug;
    const product = await findSearchableProduct(key);
    if (!product) {
      const err = new Error("Product not found");
      err.status = 404;
      throw err;
    }

    const pool = (await listSearchableProducts())
      .filter((p) => p.id !== product.id)
      .filter(
        (p) =>
          (product.category && p.category === product.category) ||
          (product.brand && p.brand === product.brand)
      )
      .slice(0, 48);

    const scoreSimilar = (p) => {
      let s = 0;
      if (p.category && p.category === product.category) s += 4;
      if (p.brand && p.brand === product.brand) s += 3;
      if (p.source === "owned" && p.inStock) s += 2;
      else if (p.source === "owned") s += 1;
      const priceDelta = Math.abs(p.price - product.price) / Math.max(product.price, 1);
      s += Math.max(0, 2 - priceDelta * 4);
      return s;
    };

    const ranked = [...pool].sort((a, b) => scoreSimilar(b) - scoreSimilar(a));

    const sellerMap = await sellersByIds([
      product.sellerId,
      ...ranked.slice(0, 14).map((p) => p.sellerId),
    ]);
    const sellerOf = (p) => {
      const s = p.sellerId ? sellerMap.get(p.sellerId) : null;
      return s
        ? { id: s.id, name: s.name, slug: s.slug }
        : null;
    };

    const similar = ranked
      .slice(0, 8)
      .map((p) => serializeProductCard(p, { seller: sellerOf(p) }));

    const alternatives = ranked
      .filter((p) => {
        if (!product.inStock || product.source !== "owned") {
          return p.source === "external" || (p.source === "owned" && p.inStock);
        }
        return p.source === "external";
      })
      .slice(0, 6)
      .map((p) => serializeProductCard(p, { seller: sellerOf(p) }));

    res.json({
      ok: true,
      product: serializeProductDetail(product, {
        seller: sellerOf(product),
      }),
      similar,
      alternatives,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
