import { Router } from "express";
import { buildHomeRecommendations } from "../services/rag/recommendations.js";

const router = Router();

function parseHomeInput(req) {
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const q = req.query || {};

  const cartIds = (
    body.cartIds ||
    String(q.cartIds || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  ).slice(0, 40);

  const limit = Math.min(
    Number(body.limit || q.limit) || 12,
    24
  );

  // Rich structured signals (preferred)
  if (body.signals && typeof body.signals === "object") {
    return {
      cartProductIds: cartIds,
      clientSignals: body.signals,
      limit,
    };
  }

  // Legacy GET query params
  return {
    cartProductIds: cartIds,
    clientQueries: String(q.queries || body.queries || "")
      .split("|")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 15),
    clientSearchProductIds: String(q.searchIds || body.searchIds || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 48),
    clientHistoryIds: String(q.historyIds || body.historyIds || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 48),
    limit,
  };
}

async function handleHome(req, res, next) {
  try {
    const input = parseHomeInput(req);
    const feed = await buildHomeRecommendations({
      userId: req.user?.id || null,
      sessionId: req.guestSessionId || null,
      ...input,
    });
    res.json({ ok: true, feed });
  } catch (err) {
    next(err);
  }
}

/** GET — legacy; POST preferred with full signals body */
router.get("/", handleHome);
router.post("/", handleHome);

export default router;
