import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

const createSchema = z.object({
  title: z.string().min(2).max(200),
  description: z.string().min(5).max(4000),
  constraints: z.record(z.string(), z.any()).optional(),
});

/** Personalized / custom order — auth required */
router.post("/", requireAuth, async (req, res, next) => {
  try {
    const body = createSchema.parse(req.body);
    const row = await prisma.customOrderRequest.create({
      data: {
        userId: req.user.id,
        title: body.title,
        description: body.description,
        constraints: JSON.stringify(body.constraints || {}),
        status: "submitted",
      },
    });
    res.status(201).json({ ok: true, customOrder: serialize(row) });
  } catch (err) {
    if (err.name === "ZodError") {
      err.status = 400;
      err.message = err.issues?.[0]?.message || "Invalid request";
    }
    next(err);
  }
});

router.get("/", requireAuth, async (req, res, next) => {
  try {
    const rows = await prisma.customOrderRequest.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    res.json({ ok: true, customOrders: rows.map(serialize) });
  } catch (err) {
    next(err);
  }
});

router.get("/:id", requireAuth, async (req, res, next) => {
  try {
    const row = await prisma.customOrderRequest.findFirst({
      where: { id: req.params.id, userId: req.user.id },
    });
    if (!row) {
      const err = new Error("Custom order not found");
      err.status = 404;
      throw err;
    }
    res.json({ ok: true, customOrder: serialize(row) });
  } catch (err) {
    next(err);
  }
});

function serialize(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    constraints: JSON.parse(row.constraints || "{}"),
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export default router;
