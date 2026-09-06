import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import {
  assertAlertAccess,
  publicAlert,
} from "../services/alerts/alerts.js";

const router = Router();

const draftSchema = z.object({
  title: z.string().min(2).max(200),
  criteria: z.record(z.string(), z.any()).optional(),
});

const updateSchema = z.object({
  title: z.string().min(2).max(200).optional(),
  criteria: z.record(z.string(), z.any()).optional(),
  status: z.enum(["draft", "paused"]).optional(),
});

const activateSchema = z.object({
  notifyEmail: z.boolean().optional(),
  notifySms: z.boolean().optional(),
});

/**
 * Soft-gate: guests (and users) may create draft alerts.
 * Notification channels stay off until /activate after auth.
 */
router.post("/", async (req, res, next) => {
  try {
    const body = draftSchema.parse(req.body);
    const alert = await prisma.alert.create({
      data: {
        title: body.title,
        criteria: JSON.stringify(body.criteria || {}),
        status: "draft",
        notifyEmail: false,
        notifySms: false,
        userId: req.user?.id || null,
        sessionId: req.guestSessionId,
      },
    });
    res.status(201).json({
      ok: true,
      alert: publicAlert(alert),
      softGate: {
        draft: true,
        message:
          "Alert saved as draft. Sign in and activate to enable SMS/Email notifications.",
      },
    });
  } catch (err) {
    if (err.name === "ZodError") {
      err.status = 400;
      err.message = err.issues?.[0]?.message || "Invalid request";
    }
    next(err);
  }
});

/** List my alerts (user) or guest-session drafts */
router.get("/", async (req, res, next) => {
  try {
    const where = req.user
      ? {
          OR: [{ userId: req.user.id }, { sessionId: req.guestSessionId }],
        }
      : { sessionId: req.guestSessionId, status: "draft" };

    const alerts = await prisma.alert.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    res.json({ ok: true, alerts: alerts.map(publicAlert) });
  } catch (err) {
    next(err);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    const alert = await prisma.alert.findUnique({ where: { id: req.params.id } });
    await assertAlertAccess(alert, {
      user: req.user,
      guestSessionId: req.guestSessionId,
    });
    res.json({ ok: true, alert: publicAlert(alert) });
  } catch (err) {
    next(err);
  }
});

/** Edit draft / pause — guest can edit own drafts; auth for managed ones */
router.patch("/:id", async (req, res, next) => {
  try {
    const body = updateSchema.parse(req.body);
    const alert = await prisma.alert.findUnique({ where: { id: req.params.id } });
    await assertAlertAccess(alert, {
      user: req.user,
      guestSessionId: req.guestSessionId,
    });

    if (alert.status === "active" && !req.user) {
      const err = new Error("Authentication required to manage active alerts");
      err.status = 401;
      throw err;
    }

    const data = {};
    if (body.title !== undefined) data.title = body.title;
    if (body.criteria !== undefined) data.criteria = JSON.stringify(body.criteria);
    if (body.status !== undefined) {
      if (body.status === "paused" && alert.status === "active" && !req.user) {
        const err = new Error("Authentication required");
        err.status = 401;
        throw err;
      }
      data.status = body.status;
    }

    const updated = await prisma.alert.update({
      where: { id: alert.id },
      data,
    });
    res.json({ ok: true, alert: publicAlert(updated) });
  } catch (err) {
    if (err.name === "ZodError") {
      err.status = 400;
      err.message = err.issues?.[0]?.message || "Invalid request";
    }
    next(err);
  }
});

/**
 * Activate notifications — requires auth.
 * Binds alert to user and enables SMS and/or Email channels.
 */
router.post("/:id/activate", requireAuth, async (req, res, next) => {
  try {
    const body = activateSchema.parse(req.body || {});
    const alert = await prisma.alert.findUnique({ where: { id: req.params.id } });
    await assertAlertAccess(alert, {
      user: req.user,
      guestSessionId: req.guestSessionId,
    });

    const notifyEmail = Boolean(body.notifyEmail);
    const notifySms = Boolean(body.notifySms);
    if (!notifyEmail && !notifySms) {
      const err = new Error("Enable at least one of notifyEmail or notifySms");
      err.status = 400;
      throw err;
    }

    if (notifyEmail && !req.user.email) {
      const err = new Error("Account has no email — cannot enable email alerts");
      err.status = 400;
      throw err;
    }
    if (notifySms && !req.user.phone) {
      const err = new Error("Account has no phone — cannot enable SMS alerts");
      err.status = 400;
      throw err;
    }

    const updated = await prisma.alert.update({
      where: { id: alert.id },
      data: {
        userId: req.user.id,
        sessionId: req.guestSessionId,
        status: "active",
        notifyEmail,
        notifySms,
        activatedAt: new Date(),
      },
    });

    res.json({
      ok: true,
      alert: publicAlert(updated),
      message: "Alert activated. Notifications enabled for selected channels.",
    });
  } catch (err) {
    if (err.name === "ZodError") {
      err.status = 400;
      err.message = err.issues?.[0]?.message || "Invalid request";
    }
    next(err);
  }
});

/** Delete — auth for active; guest may delete own drafts */
router.delete("/:id", async (req, res, next) => {
  try {
    const alert = await prisma.alert.findUnique({ where: { id: req.params.id } });
    await assertAlertAccess(alert, {
      user: req.user,
      guestSessionId: req.guestSessionId,
    });

    if (alert.status !== "draft" && !req.user) {
      const err = new Error("Authentication required");
      err.status = 401;
      throw err;
    }

    await prisma.alert.delete({ where: { id: alert.id } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
