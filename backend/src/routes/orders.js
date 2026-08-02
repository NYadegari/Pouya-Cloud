import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

const createOrderSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().int().positive().max(99).default(1),
      })
    )
    .min(1),
  note: z.string().max(500).optional(),
});

/** Place order for owned in-stock products — auth required */
router.post("/", requireAuth, async (req, res, next) => {
  try {
    const body = createOrderSchema.parse(req.body);
    const productIds = body.items.map((i) => i.productId);
    const products = await prisma.product.findMany({
      where: { id: { in: productIds } },
    });
    const byId = Object.fromEntries(products.map((p) => [p.id, p]));

    const lineItems = [];
    let total = 0;
    for (const item of body.items) {
      const product = byId[item.productId];
      if (!product) {
        const err = new Error(`Product not found: ${item.productId}`);
        err.status = 404;
        throw err;
      }
      if (product.source !== "owned") {
        const err = new Error(`Only owned products can be ordered: ${product.slug}`);
        err.status = 400;
        throw err;
      }
      if (!product.inStock) {
        const err = new Error(`Out of stock: ${product.title}`);
        err.status = 400;
        throw err;
      }
      const lineTotal = product.price * item.quantity;
      total += lineTotal;
      lineItems.push({
        productId: product.id,
        slug: product.slug,
        title: product.title,
        unitPrice: product.price,
        quantity: item.quantity,
        lineTotal,
      });
    }

    const order = await prisma.order.create({
      data: {
        userId: req.user.id,
        status: "pending",
        total,
        currency: "IRT",
        items: JSON.stringify(lineItems),
        note: body.note || null,
      },
    });

    res.status(201).json({ ok: true, order: serializeOrder(order) });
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
    const orders = await prisma.order.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    res.json({ ok: true, orders: orders.map(serializeOrder) });
  } catch (err) {
    next(err);
  }
});

router.get("/:id", requireAuth, async (req, res, next) => {
  try {
    const order = await prisma.order.findFirst({
      where: { id: req.params.id, userId: req.user.id },
    });
    if (!order) {
      const err = new Error("Order not found");
      err.status = 404;
      throw err;
    }
    res.json({ ok: true, order: serializeOrder(order) });
  } catch (err) {
    next(err);
  }
});

function serializeOrder(order) {
  return {
    id: order.id,
    status: order.status,
    total: order.total,
    currency: order.currency,
    items: JSON.parse(order.items || "[]"),
    note: order.note,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

export default router;
