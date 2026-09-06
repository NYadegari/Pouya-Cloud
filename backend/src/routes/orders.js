import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { getProfileCompleteness } from "../services/auth/profile.js";
import {
  PLATFORM_ORDER_STATUSES,
  ORDER_STATUS_META,
  buildOrderTimeline,
  orderStatusLabel,
  orderStatusDescription,
  canPayOrder,
  canCancelOrder,
  canonicalOrderStatus,
  allowedAdminOrderStatuses,
} from "../services/orders/orderLifecycle.js";

const router = Router();

/** @deprecated use PLATFORM_ORDER_STATUSES — kept for admin import compat */
export const ORDER_STATUSES = PLATFORM_ORDER_STATUSES;
export { ORDER_STATUS_META };

const createOrderSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().int().positive().max(99).default(1),
        variantId: z.string().max(64).optional().nullable(),
        colorName: z.string().max(64).optional().nullable(),
        unitPrice: z.number().int().nonnegative().optional(),
      })
    )
    .min(1),
  note: z.string().max(500).optional(),
});

function parseColorVariants(raw) {
  try {
    const list = JSON.parse(raw || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function serializeOrder(order) {
  return {
    id: order.id,
    status: order.status,
    canonicalStatus: canonicalOrderStatus(order.status),
    statusLabel: orderStatusLabel(order.status),
    statusDescription: orderStatusDescription(order.status),
    timeline: buildOrderTimeline(order.status),
    allowedAdminStatuses: allowedAdminOrderStatuses(order.status),
    total: order.total,
    currency: order.currency,
    items: JSON.parse(order.items || "[]"),
    note: order.note,
    canPay: canPayOrder(order.status),
    canCancel: canCancelOrder(order.status),
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

function assertCheckoutProfile(user) {
  const completeness = getProfileCompleteness(user);
  if (!completeness.complete) {
    const err = new Error(
      "برای ثبت سفارش، اول آدرس و اطلاعات حساب را کامل کنید."
    );
    err.status = 400;
    err.code = "PROFILE_INCOMPLETE";
    err.details = completeness;
    throw err;
  }
}

/** Place cart order — starts at pending_approval (platform must approve before pay) */
router.post("/", requireAuth, async (req, res, next) => {
  try {
    assertCheckoutProfile(req.user);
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
        const err = new Error(`کالا پیدا نشد: ${item.productId}`);
        err.status = 404;
        throw err;
      }
      if (product.source !== "owned") {
        const err = new Error(
          `فقط کالای موجودی خودی قابل خرید است: ${product.slug}`
        );
        err.status = 400;
        throw err;
      }

      const variants = parseColorVariants(product.colorVariants);
      const variant = item.variantId
        ? variants.find((v) => v.id === item.variantId)
        : null;

      const inStock = variant
        ? Boolean(variant.inStock)
        : Boolean(product.inStock);
      if (!inStock) {
        const err = new Error(
          `ناموجود: ${product.title}${variant ? ` (${variant.name})` : ""}`
        );
        err.status = 400;
        throw err;
      }

      const unitPrice = variant
        ? Number(variant.price)
        : Number(product.price);
      const lineTotal = unitPrice * item.quantity;
      total += lineTotal;
      lineItems.push({
        productId: product.id,
        slug: product.slug,
        title: product.title,
        unitPrice,
        quantity: item.quantity,
        lineTotal,
        category: product.category,
        brand: product.brand,
        sellerId: product.sellerId || null,
        variantId: variant?.id || item.variantId || null,
        colorName: variant?.name || item.colorName || null,
        colorHex: variant?.hex || null,
      });
    }

    const order = await prisma.order.create({
      data: {
        userId: req.user.id,
        status: "pending_approval",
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

/** Mock payment — only after platform approval (awaiting_payment → shipping) */
router.post("/:id/pay", requireAuth, async (req, res, next) => {
  try {
    assertCheckoutProfile(req.user);
    const order = await prisma.order.findFirst({
      where: { id: req.params.id, userId: req.user.id },
    });
    if (!order) {
      const err = new Error("سفارش پیدا نشد");
      err.status = 404;
      throw err;
    }
    if (!canPayOrder(order.status)) {
      const err = new Error(
        "پرداخت فقط بعد از تأیید سفارش توسط اپراتور / ادمین ممکن است"
      );
      err.status = 400;
      throw err;
    }
    const updated = await prisma.order.update({
      where: { id: order.id },
      data: { status: "shipping" },
    });
    res.json({
      ok: true,
      order: serializeOrder(updated),
      payment: { method: "mock", paidAt: new Date().toISOString() },
    });
  } catch (err) {
    next(err);
  }
});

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
    if (!canCancelOrder(order.status)) {
      const err = new Error("این سفارش دیگر قابل لغو نیست");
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
      const err = new Error("سفارش پیدا نشد");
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
