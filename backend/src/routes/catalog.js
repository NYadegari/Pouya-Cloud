import { Router } from "express";
import { prisma } from "../db.js";
import { CATEGORY_META } from "../services/seed.js";
import { ragSearch } from "../services/ragSearch.js";
import {
  serializeProductCard,
  serializeProductDetail,
  labelFor,
} from "../services/productDetail.js";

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
    const grouped = await prisma.product.groupBy({
      by: ["category"],
      _count: { _all: true },
    });
    const countByKey = Object.fromEntries(
      grouped.map((g) => [g.category || "other", g._count._all])
    );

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

    const products = await prisma.product.findMany({
      where: category ? { category } : undefined,
      take: limit,
    });
    products.sort(ownedFirst);

    res.json({
      ok: true,
      category,
      categoryLabel: category ? labelFor(category) : null,
      total: products.length,
      products: products.map(serializeProductCard),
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

    const products = await prisma.product.findMany({
      where: {
        AND: [
          category ? { category } : {},
          q
            ? {
                OR: [
                  { title: { contains: q } },
                  { description: { contains: q } },
                  { brand: { contains: q } },
                  { category: { contains: q } },
                ],
              }
            : {},
        ],
      },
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
    const product =
      (await prisma.product.findUnique({ where: { slug: key } })) ||
      (await prisma.product.findUnique({ where: { id: key } }));
    if (!product) {
      const err = new Error("Product not found");
      err.status = 404;
      throw err;
    }

    const pool = await prisma.product.findMany({
      where: {
        id: { not: product.id },
        OR: [
          product.category ? { category: product.category } : undefined,
          product.brand ? { brand: product.brand } : undefined,
        ].filter(Boolean),
      },
      take: 48,
    });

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
    const similar = ranked.slice(0, 8).map(serializeProductCard);

    const alternatives = ranked
      .filter((p) => {
        if (!product.inStock || product.source !== "owned") {
          return p.source === "external" || (p.source === "owned" && p.inStock);
        }
        return p.source === "external";
      })
      .slice(0, 6)
      .map(serializeProductCard);

    res.json({
      ok: true,
      product: serializeProductDetail(product),
      similar,
      alternatives,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
