import { Router } from "express";
import { listSearchableProducts } from "../services/catalog/catalogStore.js";

const router = Router();

/**
 * Public base feed — recently added products + lightweight personalization hooks later.
 * Auth optional; currently same for guest/user.
 */
router.get("/", async (req, res, next) => {
  try {
    const products = (await listSearchableProducts())
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 24);

    // Prefer owned in-stock near the top without hiding external
    products.sort((a, b) => {
      const score = (p) =>
        (p.source === "owned" ? 2 : 0) + (p.inStock ? 1 : 0);
      return score(b) - score(a);
    });

    res.json({
      ok: true,
      feed: {
        type: "base",
        authenticated: Boolean(req.user),
        items: products.map((p) => ({
          id: p.id,
          slug: p.slug,
          title: p.title,
          price: p.price,
          currency: p.currency,
          inStock: p.inStock,
          source: p.source,
          category: p.category,
          brand: p.brand,
          imageUrl: p.imageUrl,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
