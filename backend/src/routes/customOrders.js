import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { getProfileCompleteness } from "../services/auth/profile.js";
import {
  ORDER_STATUS_META,
  PLATFORM_ORDER_STATUSES,
  buildOrderTimeline,
  orderStatusLabel,
  orderStatusDescription,
  canPayOrder,
  canCancelOrder,
  canonicalOrderStatus,
  allowedAdminOrderStatuses,
} from "../services/orders/orderLifecycle.js";

const router = Router();

/** Same lifecycle as catalog orders (with legacy aliases in ORDER_STATUS_META). */
export const CUSTOM_ORDER_STATUS = ORDER_STATUS_META;
export const CUSTOM_ORDER_STATUSES = PLATFORM_ORDER_STATUSES;

const createSchema = z.object({
  title: z.string().min(2).max(200).optional(),
  description: z.string().min(10).max(4000),
  constraints: z.record(z.string(), z.any()).optional(),
});

function titleFromDescription(description) {
  const line = String(description || "")
    .trim()
    .split(/\n/)
    .map((s) => s.trim())
    .find(Boolean);
  if (!line) return "سفارش متنی";
  return line.length > 80 ? `${line.slice(0, 77)}…` : line;
}

function assertPayProfile(user) {
  const completeness = getProfileCompleteness(user);
  if (!completeness.complete) {
    const err = new Error(
      "برای پرداخت، اول آدرس و اطلاعات حساب را کامل کنید."
    );
    err.status = 400;
    err.code = "PROFILE_INCOMPLETE";
    err.details = completeness;
    throw err;
  }
}

function serialize(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    constraints: JSON.parse(row.constraints || "{}"),
    status: row.status,
    canonicalStatus: canonicalOrderStatus(row.status),
    statusLabel: orderStatusLabel(row.status),
    statusDescription: orderStatusDescription(row.status),
    timeline: buildOrderTimeline(row.status),
    allowedAdminStatuses: allowedAdminOrderStatuses(row.status),
    canPay: canPayOrder(row.status),
    canCancel: canCancelOrder(row.status),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Free-text order — starts pending_approval; pay only after platform approval */
router.post("/", requireAuth, async (req, res, next) => {
  try {
    const body = createSchema.parse(req.body);
    const title =
      (body.title || "").trim() || titleFromDescription(body.description);
    const row = await prisma.customOrderRequest.create({
      data: {
        userId: req.user.id,
        title,
        description: body.description.trim(),
        constraints: JSON.stringify(body.constraints || {}),
        status: "pending_approval",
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
      const err = new Error("سفارش پیدا نشد");
      err.status = 404;
      throw err;
    }
    res.json({ ok: true, customOrder: serialize(row) });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/pay", requireAuth, async (req, res, next) => {
  try {
    assertPayProfile(req.user);
    const row = await prisma.customOrderRequest.findFirst({
      where: { id: req.params.id, userId: req.user.id },
    });
    if (!row) {
      const err = new Error("سفارش پیدا نشد");
      err.status = 404;
      throw err;
    }
    if (!canPayOrder(row.status)) {
      const err = new Error(
        "پرداخت فقط بعد از تأیید سفارش در پنل ادمین / اپراتور ممکن است"
      );
      err.status = 400;
      throw err;
    }
    const updated = await prisma.customOrderRequest.update({
      where: { id: row.id },
      data: { status: "shipping" },
    });
    res.json({
      ok: true,
      customOrder: serialize(updated),
      payment: { method: "mock", paidAt: new Date().toISOString() },
    });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/cancel", requireAuth, async (req, res, next) => {
  try {
    const row = await prisma.customOrderRequest.findFirst({
      where: { id: req.params.id, userId: req.user.id },
    });
    if (!row) {
      const err = new Error("سفارش پیدا نشد");
      err.status = 404;
      throw err;
    }
    if (!canCancelOrder(row.status)) {
      const err = new Error("این سفارش دیگر قابل لغو نیست");
      err.status = 400;
      throw err;
    }
    const updated = await prisma.customOrderRequest.update({
      where: { id: row.id },
      data: { status: "cancelled" },
    });
    res.json({ ok: true, customOrder: serialize(updated) });
  } catch (err) {
    next(err);
  }
});

export { serialize };
export default router;
