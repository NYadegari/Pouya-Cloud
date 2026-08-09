import { Router } from "express";
import { buildHomeRecommendations } from "../services/recommendations.js";

const router = Router();

/**
 * Personalized home feed.
 * Optional query params:
 * - cartIds=id1,id2
 * - queries=q1|q2 (recent searches from client, pipe-separated)
 * - searchIds=id1,id2 (product hits from recent searches)
 */
router.get("/", async (req, res, next) => {
  try {
    const cartIds = String(req.query.cartIds || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 40);
    const clientQueries = String(req.query.queries || "")
      .split("|")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8);
    const clientSearchProductIds = String(req.query.searchIds || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 40);
    const limit = Math.min(Number(req.query.limit) || 12, 24);

    const feed = await buildHomeRecommendations({
      userId: req.user?.id || null,
      sessionId: req.guestSessionId || null,
      cartProductIds: cartIds,
      clientQueries,
      clientSearchProductIds,
      limit,
    });

    res.json({ ok: true, feed });
  } catch (err) {
    next(err);
  }
});

export default router;
