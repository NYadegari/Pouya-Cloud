import { Router } from "express";
import { z } from "zod";
import rateLimit from "express-rate-limit";
import { prisma } from "../db.js";
import { requireAuth, revokeAllUserSessions, revokeSessionByJti } from "../middleware/auth.js";
import { clearAuthCookie } from "../config/cookies.js";
import {
  normalizeEmail,
  normalizePhone,
  requestOtp,
  verifyOtpCode,
  consumeOtp,
} from "../services/auth/otp.js";
import { publicProfile, publicUser } from "../services/auth/session.js";
import { logAuth } from "../services/auth/authLog.js";
import {
  getProfileCompleteness,
  isIranMobile,
  isIranPostalCode,
} from "../services/auth/profile.js";

const router = Router();

const identityLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many identity change attempts." },
});

const patchSchema = z.object({
  preferences: z.record(z.string(), z.any()).optional(),
  firstName: z.string().trim().min(1).max(80).optional(),
  lastName: z.string().trim().min(1).max(80).optional(),
  address: z.string().trim().min(5).max(500).optional(),
  postalCode: z.string().trim().optional(),
  landline: z.string().trim().max(20).optional().nullable(),
  phone: z.string().trim().min(8).optional(),
  email: z.string().email().optional().nullable(),
});

const identitySchema = z
  .object({
    email: z.string().email().optional(),
    phone: z.string().min(8).optional(),
  })
  .refine((d) => Boolean(d.email) !== Boolean(d.phone), {
    message: "Provide exactly one of email or phone",
  });

function zodNext(err, next) {
  if (err.name === "ZodError") {
    err.status = 400;
    err.message = err.issues?.[0]?.message || "Invalid request";
  }
  next(err);
}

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
      user: req.user ? publicUser(req.user) : null,
      profile: publicProfile(profile),
      profileCompleteness: req.user
        ? getProfileCompleteness(req.user)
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

/** Update profile fields and/or preferences */
router.patch("/", requireAuth, async (req, res, next) => {
  try {
    const body = patchSchema.parse(req.body || {});
    const hasProfileField = [
      "firstName",
      "lastName",
      "address",
      "postalCode",
      "landline",
      "phone",
      "email",
    ].some((k) => body[k] !== undefined);
    const hasPrefs = body.preferences && typeof body.preferences === "object";

    if (!hasProfileField && !hasPrefs) {
      const err = new Error(
        "Provide preferences and/or profile fields (firstName, lastName, address, postalCode, phone, …)"
      );
      err.status = 400;
      throw err;
    }

    const data = {};
    if (body.firstName !== undefined) data.firstName = body.firstName;
    if (body.lastName !== undefined) data.lastName = body.lastName;
    if (body.address !== undefined) data.address = body.address;
    if (body.postalCode !== undefined) {
      if (!isIranPostalCode(body.postalCode)) {
        const err = new Error("کد پستی باید ۱۰ رقم باشد");
        err.status = 400;
        throw err;
      }
      data.postalCode = body.postalCode.trim();
    }
    if (body.landline !== undefined) {
      data.landline = body.landline ? String(body.landline).trim() : null;
    }
    if (body.phone !== undefined) {
      const phone = normalizePhone(body.phone);
      if (!isIranMobile(phone)) {
        const err = new Error("شماره موبایل معتبر نیست (مثل 09121234567)");
        err.status = 400;
        throw err;
      }
      const clash = await prisma.user.findFirst({
        where: { phone, NOT: { id: req.user.id } },
      });
      if (clash) {
        const err = new Error("این شماره موبایل قبلاً ثبت شده است");
        err.status = 409;
        throw err;
      }
      data.phone = phone;
    }
    if (body.email !== undefined) {
      if (body.email === null || body.email === "") {
        data.email = null;
      } else {
        const email = normalizeEmail(body.email);
        const clash = await prisma.user.findFirst({
          where: { email, NOT: { id: req.user.id } },
        });
        if (clash) {
          const err = new Error("این ایمیل قبلاً ثبت شده است");
          err.status = 409;
          throw err;
        }
        data.email = email;
      }
    }

    let user = req.user;
    if (Object.keys(data).length > 0) {
      user = await prisma.user.update({
        where: { id: req.user.id },
        data,
      });
    }

    let profile = await prisma.digitalProfile.findUnique({
      where: { userId: req.user.id },
    });

    if (hasPrefs) {
      const prev = profile ? JSON.parse(profile.preferences || "{}") : {};
      const merged = { ...prev, ...body.preferences };
      profile = await prisma.digitalProfile.upsert({
        where: { userId: req.user.id },
        create: {
          userId: req.user.id,
          sessionId: req.guestSessionId,
          preferences: JSON.stringify(merged),
        },
        update: {
          preferences: JSON.stringify(merged),
        },
      });
    }

    const completeness = getProfileCompleteness(user);
    res.json({
      ok: true,
      user: publicUser(user),
      profile: publicProfile(profile),
      profileCompleteness: completeness,
    });
  } catch (err) {
    zodNext(err, next);
  }
});

/** Phase 5 — request OTP to change/add email or phone */
router.post("/identity/request", requireAuth, identityLimiter, async (req, res, next) => {
  try {
    const body = identitySchema.parse(req.body);
    const channel = body.email ? "email" : "phone";
    const destination = body.email
      ? normalizeEmail(body.email)
      : normalizePhone(body.phone);

    const clash =
      channel === "email"
        ? await prisma.user.findFirst({
            where: { email: destination, NOT: { id: req.user.id } },
          })
        : await prisma.user.findFirst({
            where: { phone: destination, NOT: { id: req.user.id } },
          });
    if (clash) {
      const err = new Error("This identity is already used by another account");
      err.status = 409;
      throw err;
    }

    const result = await requestOtp(body);
    logAuth("identity_change_requested", {
      userId: req.user.id,
      channel: result.channel,
      destination: result.destination,
    });
    res.json({
      ok: true,
      message: `Verification code sent to new ${result.channel}`,
      ...result,
    });
  } catch (err) {
    zodNext(err, next);
  }
});

/** Phase 5 — confirm identity change after OTP */
router.post("/identity/confirm", requireAuth, identityLimiter, async (req, res, next) => {
  try {
    const body = identitySchema
      .extend({ code: z.string().min(4).max(8) })
      .parse(req.body);
    const verified = await verifyOtpCode(body);

    const clash =
      verified.channel === "email"
        ? await prisma.user.findFirst({
            where: { email: verified.destination, NOT: { id: req.user.id } },
          })
        : await prisma.user.findFirst({
            where: { phone: verified.destination, NOT: { id: req.user.id } },
          });
    if (clash) {
      const err = new Error("This identity is already used by another account");
      err.status = 409;
      throw err;
    }

    // Phone + email can coexist; phone is required for profile completeness
    const data =
      verified.channel === "email"
        ? { email: verified.destination }
        : { phone: verified.destination };

    const user = await prisma.user.update({
      where: { id: req.user.id },
      data,
    });
    await consumeOtp(verified.challengeId);

    logAuth("identity_changed", {
      userId: user.id,
      channel: verified.channel,
      destination: verified.destination,
    });

    res.json({
      ok: true,
      user: publicUser(user),
      profileCompleteness: getProfileCompleteness(user),
    });
  } catch (err) {
    zodNext(err, next);
  }
});

/** Phase 5 — list auth sessions */
router.get("/sessions", requireAuth, async (req, res, next) => {
  try {
    const sessions = await prisma.authSession.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: "desc" },
      take: 30,
    });
    res.json({
      ok: true,
      sessions: sessions.map((s) => ({
        id: s.id,
        jti: s.jti,
        userAgent: s.userAgent,
        ip: s.ip,
        createdAt: s.createdAt,
        lastSeenAt: s.lastSeenAt,
        expiresAt: s.expiresAt,
        revokedAt: s.revokedAt,
        current: s.jti === req.authJti,
      })),
    });
  } catch (err) {
    next(err);
  }
});

/** Phase 5 — revoke one session */
router.delete("/sessions/:id", requireAuth, async (req, res, next) => {
  try {
    const session = await prisma.authSession.findFirst({
      where: { id: req.params.id, userId: req.user.id },
    });
    if (!session) {
      const err = new Error("Session not found");
      err.status = 404;
      throw err;
    }
    await revokeSessionByJti(session.jti);
    const clearedCurrent = session.jti === req.authJti;
    if (clearedCurrent) clearAuthCookie(res);
    logAuth("session_revoked", { userId: req.user.id, sessionId: session.id });
    res.json({ ok: true, clearedCurrent });
  } catch (err) {
    next(err);
  }
});

/** Phase 5 — logout everywhere */
router.post("/sessions/revoke-all", requireAuth, async (req, res, next) => {
  try {
    await revokeAllUserSessions(req.user.id);
    clearAuthCookie(res);
    logAuth("sessions_revoked_all", { userId: req.user.id });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/** Phase 5 — export account data (GDPR-style skeleton) */
router.get("/export", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user.id;
    const [user, profile, events, orders, customOrders, alerts, sessions] =
      await Promise.all([
        prisma.user.findUnique({ where: { id: userId } }),
        prisma.digitalProfile.findUnique({ where: { userId } }),
        prisma.behaviorEvent.findMany({
          where: { userId },
          orderBy: { occurredAt: "desc" },
          take: 500,
        }),
        prisma.order.findMany({ where: { userId }, take: 100 }),
        prisma.customOrderRequest.findMany({ where: { userId }, take: 100 }),
        prisma.alert.findMany({ where: { userId }, take: 100 }),
        prisma.authSession.findMany({ where: { userId }, take: 50 }),
      ]);

    res.json({
      ok: true,
      exportedAt: new Date().toISOString(),
      data: {
        user: publicUser(user),
        profile: publicProfile(profile),
        events: events.map((e) => ({
          id: e.id,
          type: e.type,
          payload: JSON.parse(e.payload || "{}"),
          occurredAt: e.occurredAt,
        })),
        orders,
        customOrders,
        alerts,
        sessions: sessions.map((s) => ({
          id: s.id,
          createdAt: s.createdAt,
          lastSeenAt: s.lastSeenAt,
          revokedAt: s.revokedAt,
          userAgent: s.userAgent,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

/** Phase 5 — delete account */
router.delete("/", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user.id;
    await prisma.order.deleteMany({ where: { userId } });
    await prisma.customOrderRequest.deleteMany({ where: { userId } });
    await prisma.user.delete({ where: { id: userId } });
    clearAuthCookie(res);
    logAuth("account_deleted", { userId });
    res.json({ ok: true, deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
