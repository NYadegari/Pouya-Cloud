import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { requestOtp, verifyOtpCode } from "../services/otp.js";
import {
  findOrCreateUserByDestination,
  mergeGuestIntoUser,
} from "../services/merge.js";
import { signAuthToken } from "../middleware/auth.js";
import { clearAuthCookie, setAuthCookie } from "../config/cookies.js";
import { prisma } from "../db.js";

const router = Router();

const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
});

const identifierSchema = z
  .object({
    email: z.string().email().optional(),
    phone: z.string().min(8).optional(),
  })
  .refine((d) => Boolean(d.email) !== Boolean(d.phone), {
    message: "Provide exactly one of email or phone",
  });

router.post("/otp/request", otpLimiter, async (req, res, next) => {
  try {
    const body = identifierSchema.parse(req.body);
    const result = await requestOtp(body);
    res.json({
      ok: true,
      message: `Verification code sent via ${result.channel}`,
      ...result,
    });
  } catch (err) {
    if (err.name === "ZodError") {
      err.status = 400;
      err.message = err.issues?.[0]?.message || "Invalid request";
    }
    next(err);
  }
});

router.post("/otp/verify", otpLimiter, async (req, res, next) => {
  try {
    const body = identifierSchema
      .extend({ code: z.string().min(4).max(8) })
      .parse(req.body);

    const verified = await verifyOtpCode(body);
    const { user, isNew } = await findOrCreateUserByDestination(verified);

    await mergeGuestIntoUser({
      userId: user.id,
      guestSessionId: req.guestSessionId,
    });

    const token = await signAuthToken(user.id);
    setAuthCookie(res, token);

    const profile = await prisma.digitalProfile.findFirst({
      where: { OR: [{ userId: user.id }, { sessionId: req.guestSessionId }] },
    });

    res.json({
      ok: true,
      isNew,
      user: publicUser(user),
      profile: publicProfile(profile),
    });
  } catch (err) {
    if (err.name === "ZodError") {
      err.status = 400;
      err.message = err.issues?.[0]?.message || "Invalid request";
    }
    next(err);
  }
});

router.post("/logout", async (req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

router.get("/session", async (req, res) => {
  res.json({
    authenticated: Boolean(req.user),
    guestSessionId: req.guestSessionId,
    user: req.user ? publicUser(req.user) : null,
  });
});

function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    phone: user.phone,
    createdAt: user.createdAt,
  };
}

function publicProfile(profile) {
  if (!profile) return null;
  return {
    id: profile.id,
    sessionId: profile.sessionId,
    userId: profile.userId,
    preferences: JSON.parse(profile.preferences || "{}"),
    affinityScores: JSON.parse(profile.affinityScores || "{}"),
  };
}

export default router;
