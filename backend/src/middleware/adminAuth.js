import { scryptSync, randomBytes, timingSafeEqual } from "crypto";
import { jwtVerify, SignJWT } from "jose";
import { prisma } from "../db.js";
import { cookiePolicy } from "../config/cookies.js";

const secret = () =>
  new TextEncoder().encode(
    process.env.JWT_SECRET || "pouya-cloud-dev-secret-change-me"
  );

const adminTtlDays = () => Number(process.env.ADMIN_COOKIE_MAX_AGE_DAYS || 7);

export function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(String(password), salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  const [salt, hash] = String(stored || "").split(":");
  if (!salt || !hash) return false;
  const next = scryptSync(String(password), salt, 64);
  const prev = Buffer.from(hash, "hex");
  if (prev.length !== next.length) return false;
  return timingSafeEqual(prev, next);
}

export async function signAdminToken(adminId) {
  return new SignJWT({ sub: adminId, role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${adminTtlDays()}d`)
    .sign(secret());
}

export async function verifyAdminToken(token) {
  const { payload } = await jwtVerify(token, secret());
  if (payload.role !== "admin") {
    const err = new Error("Not an admin token");
    err.status = 401;
    throw err;
  }
  return { adminId: payload.sub };
}

/** Ensure default admin exists from env (dev-friendly). */
export async function ensureAdminSeed() {
  const username = (process.env.ADMIN_USERNAME || "admin").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "PouyaAdmin1404";
  const existing = await prisma.admin.findUnique({ where: { username } });
  if (existing) {
    return { seeded: false, username };
  }
  await prisma.admin.create({
    data: {
      username,
      passwordHash: hashPassword(password),
    },
  });
  return { seeded: true, username };
}

export async function optionalAdmin(req, _res, next) {
  try {
    const token = req.cookies?.[cookiePolicy.admin.name];
    if (!token) {
      req.admin = null;
      return next();
    }
    const { adminId } = await verifyAdminToken(token);
    const admin = await prisma.admin.findUnique({ where: { id: adminId } });
    req.admin = admin
      ? { id: admin.id, username: admin.username }
      : null;
    next();
  } catch {
    req.admin = null;
    next();
  }
}

export function requireAdmin(req, _res, next) {
  if (!req.admin) {
    const err = new Error("Admin authentication required");
    err.status = 401;
    return next(err);
  }
  next();
}
