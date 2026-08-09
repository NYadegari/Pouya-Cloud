import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "fulfilled",
  "cancelled",
];

export const ORDER_STATUS_META = {
  pending: {
    label: "در انتظار تأیید",
    step: 1,
    description: "سفارش ثبت شد و منتظر بررسی است.",
  },
  confirmed: {
    label: "تأیید شده",
    step: 2,
    description: "سفارش تأیید شد و در حال آماده‌سازی است.",
  },
  fulfilled: {
    label: "تحویل / تکمیل",
    step: 3,
    description: "سفارش تکمیل یا ارسال شده است.",
  },
  cancelled: {
    label: "لغو شده",
    step: -1,
    description: "این سفارش لغو شده است.",
  },
};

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

function serializeOrder(order) {
  const meta = ORDER_STATUS_META[order.status] || {
    label: order.status,
    step: 0,
    description: "",
  };
  const timeline = ["pending", "confirmed", "fulfilled"].map((key) => {
    const m = ORDER_STATUS_META[key];
    const currentStep = meta.step;
    let state = "upcoming";
    if (order.status === "cancelled") {
      state = key === "pending" ? "done" : "skipped";
    } else if (currentStep > m.step) state = "done";
    else if (currentStep === m.step) state = "current";
    return { key, label: m.label, state };
  });

  return {
    id: order.id,
    status: order.status,
    statusLabel: meta.label,
    statusDescription: meta.description,
    timeline,
    total: order.total,
    currency: order.currency,
    items: JSON.parse(order.items || "[]"),
    note: order.note,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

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
        category: product.category,
        brand: product.brand,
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
    res.json({
      ok: true,
      statuses: ORDER_STATUS_META,
      orders: orders.map(serializeOrder),
    });
  } catch (err) {
    next(err);
  }
});

/** User cancels a pending order */
router.post("/:id/cancel", requireAuth, async (req, res, next) => {
  try {
    const order = await prisma.order.findFirst({
      where: { id: req.params.id, userId: req.user.id },
    });
    if (!order) {
      const err = new Error("سفارش پیدا نشد");
      err.status = 404;
      throw err;
    }
    if (order.status !== "pending") {
      const err = new Error("فقط سفارش‌های در انتظار تأیید قابل لغو هستند");
      err.status = 400;
      throw err;
    }
    const updated = await prisma.order.update({
      where: { id: order.id },
      data: { status: "cancelled" },
    });
    res.json({ ok: true, order: serializeOrder(updated) });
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

export { serializeOrder };

export default router;
