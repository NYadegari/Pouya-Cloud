import { Router } from "express";
import { prisma } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

/** Current identity: guest profile and/or authenticated user */
router.get("/", async (req, res, next) => {
  try {
    let profile = req.guestProfile;

    if (req.user) {
      const userProfile = await prisma.digitalProfile.findUnique({
        where: { userId: req.user.id },
      });
      if (userProfile) profile = userProfile;
    }

    const recentEvents = await prisma.behaviorEvent.findMany({
      where: {
        OR: [
          profile ? { profileId: profile.id } : undefined,
          req.user ? { userId: req.user.id } : undefined,
          { sessionHint: req.guestSessionId },
        ].filter(Boolean),
      },
      orderBy: { occurredAt: "desc" },
      take: 20,
    });

    res.json({
      authenticated: Boolean(req.user),
      guestSessionId: req.guestSessionId,
      user: req.user
        ? {
            id: req.user.id,
            email: req.user.email,
            phone: req.user.phone,
            createdAt: req.user.createdAt,
          }
        : null,
      profile: profile
        ? {
            id: profile.id,
            sessionId: profile.sessionId,
            userId: profile.userId,
            preferences: JSON.parse(profile.preferences || "{}"),
            affinityScores: JSON.parse(profile.affinityScores || "{}"),
          }
        : null,
      recentEvents: recentEvents.map((e) => ({
        id: e.id,
        type: e.type,
        payload: JSON.parse(e.payload || "{}"),
        occurredAt: e.occurredAt,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.patch("/", requireAuth, async (req, res, next) => {
  try {
    const preferences = req.body?.preferences;
    if (!preferences || typeof preferences !== "object") {
      const err = new Error("preferences object is required");
      err.status = 400;
      throw err;
    }

    const profile = await prisma.digitalProfile.upsert({
      where: { userId: req.user.id },
      create: {
        userId: req.user.id,
        sessionId: req.guestSessionId,
        preferences: JSON.stringify(preferences),
      },
      update: {
        preferences: JSON.stringify(preferences),
      },
    });

    res.json({
      ok: true,
      profile: {
        id: profile.id,
        preferences: JSON.parse(profile.preferences || "{}"),
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
