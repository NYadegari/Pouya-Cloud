import { Router } from "express";
import { prisma } from "../db.js";

const router = Router();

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
    brand: p.brand,
  };
}

/** Owned-in-stock first, then other owned, then external */
function ownedFirst(a, b) {
  const rank = (p) => {
    if (p.source === "owned" && p.inStock) return 0;
    if (p.source === "owned") return 1;
    return 2;
  };
  return rank(a) - rank(b) || a.title.localeCompare(b.title);
}

/** Public browse */
router.get("/browse", async (req, res, next) => {
  try {
    const category = req.query.category ? String(req.query.category) : null;
    const products = await prisma.product.findMany({
      where: category ? { category } : undefined,
      take: 48,
    });
    products.sort(ownedFirst);
    res.json({ ok: true, products: products.map(serializeProduct) });
  } catch (err) {
    next(err);
  }
});

/** Public keyword search (simple contains) */
router.get("/search", async (req, res, next) => {
  try {
    const q = String(req.query.q || "").trim();
    if (!q) {
      return res.json({ ok: true, query: q, products: [] });
    }
    const products = await prisma.product.findMany({
      where: {
        OR: [
          { title: { contains: q } },
          { description: { contains: q } },
          { brand: { contains: q } },
          { category: { contains: q } },
        ],
      },
      take: 40,
    });
    products.sort(ownedFirst);
    res.json({ ok: true, query: q, products: products.map(serializeProduct) });
  } catch (err) {
    next(err);
  }
});

/** Public PDP by id or slug */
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
    res.json({ ok: true, product: serializeProduct(product) });
  } catch (err) {
    next(err);
  }
});

export default router;
