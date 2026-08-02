import { createHash, randomInt } from "crypto";
import { prisma } from "../db.js";
import { deliverOtp } from "./delivery.js";
import { toIranMobile } from "./sms/melipayamak.js";

const OTP_TTL_MINUTES = Number(process.env.OTP_TTL_MINUTES || 5);
const OTP_LENGTH = Number(process.env.OTP_LENGTH || 6);

export function hashOtp(code) {
  return createHash("sha256").update(String(code)).digest("hex");
}

export function generateOtp() {
  const max = 10 ** OTP_LENGTH;
  const n = randomInt(0, max);
  return String(n).padStart(OTP_LENGTH, "0");
}

export function normalizeEmail(email) {
  return String(email).trim().toLowerCase();
}

/** Keep digits; allow leading + for IR/intl; store IR mobiles as 09… */
export function normalizePhone(phone) {
  const iran = toIranMobile(phone);
  if (/^09\d{9}$/.test(iran)) return iran;
  const raw = String(phone).trim();
  const hasPlus = raw.startsWith("+");
  const digits = raw.replace(/\D/g, "");
  return hasPlus ? `+${digits}` : digits;
}

/**
 * Create OTP challenge for email OR phone, then deliver it.
 */
export async function requestOtp({ email, phone }) {
  const hasEmail = Boolean(email);
  const hasPhone = Boolean(phone);

  if (hasEmail === hasPhone) {
    const err = new Error("Provide exactly one of: email or phone");
    err.status = 400;
    throw err;
  }

  const channel = hasEmail ? "email" : "phone";
  const destination = hasEmail
    ? normalizeEmail(email)
    : normalizePhone(phone);

  if (channel === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(destination)) {
    const err = new Error("Invalid email address");
    err.status = 400;
    throw err;
  }
  if (channel === "phone" && !/^09\d{9}$/.test(destination)) {
    const err = new Error(
      "Invalid phone number. Use Iranian mobile like 09121234567"
    );
    err.status = 400;
    throw err;
  }

  const code = generateOtp();
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);

  // Cooldown: block rapid re-requests for same destination (Phase 6)
  const cooldownSec = Number(process.env.OTP_REQUEST_COOLDOWN_SEC || 60);
  const recent = await prisma.otpChallenge.findFirst({
    where: {
      channel,
      destination,
      createdAt: { gt: new Date(Date.now() - cooldownSec * 1000) },
    },
    orderBy: { createdAt: "desc" },
  });
  if (recent) {
    const err = new Error(
      `Please wait ${cooldownSec}s before requesting another code`
    );
    err.status = 429;
    throw err;
  }

  await prisma.otpChallenge.create({
    data: {
      channel,
      destination,
      codeHash: hashOtp(code),
      expiresAt,
    },
  });

  const delivery = await deliverOtp({ channel, destination, code });

  const exposeDevCode = process.env.OTP_EXPOSE_DEV_CODE === "true";

  return {
    channel,
    destination,
    expiresInSeconds: OTP_TTL_MINUTES * 60,
    delivery: {
      delivered: delivery.delivered,
      mode: delivery.mode,
    },
    ...(exposeDevCode ? { devCode: code } : {}),
  };
}

export async function verifyOtpCode({ email, phone, code }) {
  const hasEmail = Boolean(email);
  const hasPhone = Boolean(phone);

  if (hasEmail === hasPhone) {
    const err = new Error("Provide exactly one of: email or phone");
    err.status = 400;
    throw err;
  }
  if (!code || String(code).length < 4) {
    const err = new Error("Verification code is required");
    err.status = 400;
    throw err;
  }

  const channel = hasEmail ? "email" : "phone";
  const destination = hasEmail
    ? normalizeEmail(email)
    : normalizePhone(phone);

  const challenge = await prisma.otpChallenge.findFirst({
    where: {
      channel,
      destination,
      consumedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
  });

  if (!challenge) {
    const err = new Error("No active verification code. Request a new one.");
    err.status = 400;
    throw err;
  }

  if (challenge.attempts >= 5) {
    const err = new Error("Too many attempts. Request a new code.");
    err.status = 429;
    throw err;
  }

  await prisma.otpChallenge.update({
    where: { id: challenge.id },
    data: { attempts: { increment: 1 } },
  });

  if (challenge.codeHash !== hashOtp(code)) {
    const err = new Error("Invalid verification code");
    err.status = 400;
    throw err;
  }

  await prisma.otpChallenge.update({
    where: { id: challenge.id },
    data: { consumedAt: new Date() },
  });

  return { channel, destination };
}
