import { jwtVerify, SignJWT } from "jose";
import { cookiePolicy } from "../config/cookies.js";
import { prisma } from "../db.js";

const secret = () =>
  new TextEncoder().encode(
    process.env.JWT_SECRET || "pouya-cloud-dev-secret-change-me"
  );

export async function signAuthToken(userId) {
  return new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${process.env.AUTH_COOKIE_MAX_AGE_DAYS || 30}d`)
    .sign(secret());
}

export async function verifyAuthToken(token) {
  const { payload } = await jwtVerify(token, secret());
  return payload.sub;
}

/** Attach req.user when auth cookie is valid; never blocks. */
export async function optionalAuth(req, _res, next) {
  try {
    const token = req.cookies?.[cookiePolicy.auth.name];
    if (!token) {
      req.user = null;
      return next();
    }
    const userId = await verifyAuthToken(token);
    const user = await prisma.user.findUnique({ where: { id: userId } });
    req.user = user || null;
    next();
  } catch {
    req.user = null;
    next();
  }
}

export function requireAuth(req, _res, next) {
  if (!req.user) {
    const err = new Error("Authentication required");
    err.status = 401;
    return next(err);
  }
  next();
}
