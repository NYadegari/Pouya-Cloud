import { jwtVerify, SignJWT } from "jose";
import { randomUUID } from "crypto";
import { cookiePolicy } from "../config/cookies.js";
import { prisma } from "../db.js";
import { logAuth, touchSession } from "../services/auth/authLog.js";

const secret = () =>
  new TextEncoder().encode(
    process.env.JWT_SECRET || "pouya-cloud-dev-secret-change-me"
  );

const authTtlDays = () => Number(process.env.AUTH_COOKIE_MAX_AGE_DAYS || 30);

export async function signAuthToken(userId, { jti } = {}) {
  const id = jti || randomUUID();
  const token = await new SignJWT({ sub: userId, jti: id })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${authTtlDays()}d`)
    .setJti(id)
    .sign(secret());
  return { token, jti: id, expiresAt: new Date(Date.now() + authTtlDays() * 86400000) };
}

export async function verifyAuthToken(token) {
  const { payload } = await jwtVerify(token, secret());
  return {
    userId: payload.sub,
    jti: payload.jti || null,
  };
}

/** Create DB-backed session row for revoke/list (Phase 5). */
export async function createAuthSession({
  userId,
  jti,
  expiresAt,
  userAgent,
  ip,
}) {
  return prisma.authSession.create({
    data: {
      userId,
      jti,
      expiresAt,
      userAgent: userAgent ? String(userAgent).slice(0, 400) : null,
      ip: ip ? String(ip).slice(0, 80) : null,
    },
  });
}

export async function revokeSessionByJti(jti) {
  if (!jti) return;
  await prisma.authSession.updateMany({
    where: { jti, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function revokeAllUserSessions(userId) {
  await prisma.authSession.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

/** Attach req.user when auth cookie is valid and session not revoked. */
export async function optionalAuth(req, _res, next) {
  try {
    const token = req.cookies?.[cookiePolicy.auth.name];
    if (!token) {
      req.user = null;
      req.authJti = null;
      return next();
    }
    const { userId, jti } = await verifyAuthToken(token);

    if (jti) {
      const session = await prisma.authSession.findUnique({ where: { jti } });
      if (!session || session.revokedAt || session.expiresAt < new Date()) {
        req.user = null;
        req.authJti = null;
        return next();
      }
      touchSession(jti);
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    req.user = user || null;
    req.authJti = jti;
    next();
  } catch {
    req.user = null;
    req.authJti = null;
    next();
  }
}

export function requireAuth(req, _res, next) {
  if (!req.user) {
    logAuth("require_auth_denied", {
      path: req.originalUrl || req.url,
      method: req.method,
      guestSessionId: req.guestSessionId || null,
    });
    const err = new Error("Authentication required");
    err.status = 401;
    return next(err);
  }
  next();
}
