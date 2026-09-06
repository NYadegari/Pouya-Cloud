import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import {
  requestOtp,
  verifyOtpCode,
  consumeOtp,
  normalizeEmail,
  normalizePhone,
} from "../services/auth/otp.js";
import { findOrCreateUserByDestination } from "../services/auth/merge.js";
import { prisma } from "../db.js";
import { clearAuthCookie } from "../config/cookies.js";
import { revokeSessionByJti } from "../middleware/auth.js";
import { logAuth } from "../services/auth/authLog.js";
import {
  establishAuthSession,
  publicProfile,
  publicUser,
} from "../services/auth/session.js";

const router = Router();

const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.OTP_RATE_LIMIT_MAX || 10),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many auth attempts. Try again later." },
});

const identifierSchema = z
  .object({
    email: z.string().email().optional(),
    phone: z.string().min(8).optional(),
  })
  .refine((d) => Boolean(d.email) !== Boolean(d.phone), {
    message: "Provide exactly one of email or phone",
  });

const verifySchema = identifierSchema.extend({
  code: z.string().min(4).max(8),
});

function zodNext(err, next) {
  if (err.name === "ZodError") {
    err.status = 400;
    err.message = err.issues?.[0]?.message || "Invalid request";
  }
  next(err);
}

/** Step 1 of OTP login/register: send code */
router.post("/otp/request", otpLimiter, async (req, res, next) => {
  try {
    const body = identifierSchema.parse(req.body);
    const result = await requestOtp(body);
    logAuth("otp_requested", {
      channel: result.channel,
      destination: result.destination,
    });
    res.json({
      ok: true,
      message: `Verification code sent via ${result.channel}`,
      ...result,
    });
  } catch (err) {
    logAuth("otp_request_failed", { error: err.message, status: err.status });
    zodNext(err, next);
  }
});

/**
 * Unified verify (find-or-create): merge guest, rotate cookie, set JWT.
 */
router.post("/otp/verify", otpLimiter, async (req, res, next) => {
  try {
    const body = verifySchema.parse(req.body);
    const verified = await verifyOtpCode(body);
    const { user, isNew } = await findOrCreateUserByDestination(verified);
    const mode = isNew ? "register" : "login";
    const { guestSessionId, profile } = await establishAuthSession({
      res,
      req,
      user,
      guestSessionId: req.guestSessionId,
      mode,
    });
    await consumeOtp(verified.challengeId);

    res.json({
      ok: true,
      mode,
      isNew,
      user: publicUser(user),
      profile: publicProfile(profile),
      guestSessionId,
    });
  } catch (err) {
    logAuth("otp_verify_failed", { error: err.message, status: err.status });
    zodNext(err, next);
  }
});

/** Sign-up: new accounts only */
router.post("/register", otpLimiter, async (req, res, next) => {
  try {
    const body = verifySchema.parse(req.body);
    const channel = body.email ? "email" : "phone";
    const destination = body.email
      ? normalizeEmail(body.email)
      : normalizePhone(body.phone);

    const existing =
      channel === "email"
        ? await prisma.user.findUnique({ where: { email: destination } })
        : await prisma.user.findUnique({ where: { phone: destination } });

    if (existing) {
      const err = new Error("این حساب از قبل وجود دارد — وارد شوید");
      err.status = 409;
      throw err;
    }

    const verified = await verifyOtpCode(body);
    const { user, isNew } = await findOrCreateUserByDestination(verified);
    const { guestSessionId, profile } = await establishAuthSession({
      res,
      req,
      user,
      guestSessionId: req.guestSessionId,
      mode: "register",
    });
    await consumeOtp(verified.challengeId);

    res.status(201).json({
      ok: true,
      mode: "register",
      isNew,
      user: publicUser(user),
      profile: publicProfile(profile),
      guestSessionId,
    });
  } catch (err) {
    logAuth("register_failed", { error: err.message, status: err.status });
    zodNext(err, next);
  }
});

/** Login: existing accounts only */
router.post("/login", otpLimiter, async (req, res, next) => {
  try {
    const body = verifySchema.parse(req.body);
    const channel = body.email ? "email" : "phone";
    const destination = body.email
      ? normalizeEmail(body.email)
      : normalizePhone(body.phone);

    const user =
      channel === "email"
        ? await prisma.user.findUnique({ where: { email: destination } })
        : await prisma.user.findUnique({ where: { phone: destination } });

    if (!user) {
      const err = new Error("حسابی پیدا نشد — ابتدا ثبت‌نام کنید");
      err.status = 404;
      throw err;
    }

    const verified = await verifyOtpCode(body);
    const { guestSessionId, profile } = await establishAuthSession({
      res,
      req,
      user,
      guestSessionId: req.guestSessionId,
      mode: "login",
    });
    await consumeOtp(verified.challengeId);

    res.json({
      ok: true,
      mode: "login",
      isNew: false,
      user: publicUser(user),
      profile: publicProfile(profile),
      guestSessionId,
    });
  } catch (err) {
    logAuth("login_failed", { error: err.message, status: err.status });
    zodNext(err, next);
  }
});

router.post("/logout", async (req, res) => {
  if (req.authJti) {
    await revokeSessionByJti(req.authJti);
  }
  clearAuthCookie(res);
  logAuth("logout", { userId: req.user?.id || null, jti: req.authJti || null });
  res.json({ ok: true });
});

router.get("/session", async (req, res) => {
  res.json({
    authenticated: Boolean(req.user),
    guestSessionId: req.guestSessionId,
    user: req.user ? publicUser(req.user) : null,
  });
});

export default router;
