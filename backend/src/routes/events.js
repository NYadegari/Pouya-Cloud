import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";

const router = Router();

const eventSchema = z.object({
  type: z.string().min(1).max(64),
  payload: z.record(z.string(), z.any()).optional(),
});

/** Record first-party on-site behavior (guest or user) */
router.post("/", async (req, res, next) => {
  try {
    const body = eventSchema.parse(req.body);
    const profile = req.guestProfile;

    const event = await prisma.behaviorEvent.create({
      data: {
        type: body.type,
        payload: JSON.stringify(body.payload || {}),
        profileId: profile?.id,
        userId: req.user?.id || profile?.userId || null,
        sessionHint: req.guestSessionId,
      },
    });

    res.status(201).json({
      ok: true,
      event: {
        id: event.id,
        type: event.type,
        occurredAt: event.occurredAt,
      },
    });
  } catch (err) {
    if (err.name === "ZodError") {
      err.status = 400;
      err.message = err.issues?.[0]?.message || "Invalid event";
    }
    next(err);
  }
});

export default router;
