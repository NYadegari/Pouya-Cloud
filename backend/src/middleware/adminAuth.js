import { scryptSync, randomBytes, timingSafeEqual } from "crypto";
import { jwtVerify, SignJWT } from "jose";
import { prisma } from "../db.js";
import { cookiePolicy } from "../config/cookies.js";
import {
  normalizeStaffRole,
  roleHasPermission,
  serializeStaff,
  STAFF_ROLES,
} from "../services/staff/permissions.js";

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

export async function signAdminToken(adminId, role = "admin") {
  return new SignJWT({
    sub: adminId,
    role: normalizeStaffRole(role),
    typ: "staff",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${adminTtlDays()}d`)
    .sign(secret());
}

export async function verifyAdminToken(token) {
  const { payload } = await jwtVerify(token, secret());
  const role = normalizeStaffRole(payload.role);
  if (payload.typ && payload.typ !== "staff") {
    const err = new Error("Not a staff token");
    err.status = 401;
    throw err;
  }
  // Accept legacy tokens that only had role:"admin"
  if (!STAFF_ROLES.includes(role) && payload.role !== "admin") {
    const err = new Error("Not a staff token");
    err.status = 401;
    throw err;
  }
  return { adminId: payload.sub, role };
}

async function upsertStaffSeed({
  username,
  password,
  role,
  displayName,
  sellerId,
}) {
  const existing = await prisma.admin.findUnique({ where: { username } });
  if (existing) {
    const data = {};
    if (existing.role !== role) data.role = role;
    if (!existing.displayName && displayName) data.displayName = displayName;
    if (sellerId && existing.sellerId !== sellerId) data.sellerId = sellerId;
    if (Object.keys(data).length) {
      await prisma.admin.update({ where: { id: existing.id }, data });
    }
    return { seeded: false, username, role };
  }
  await prisma.admin.create({
    data: {
      username,
      passwordHash: hashPassword(password),
      role,
      displayName,
      isActive: true,
      sellerId: sellerId || null,
    },
  });
  return { seeded: true, username, role };
}

/** Ensure default staff accounts exist (dev-friendly). */
export async function ensureAdminSeed() {
  const results = [];

  results.push(
    await upsertStaffSeed({
      username: (process.env.SUPERADMIN_USERNAME || "superadmin")
        .trim()
        .toLowerCase(),
      password: process.env.SUPERADMIN_PASSWORD || "PouyaSuperAdmin1404",
      role: "superadmin",
      displayName: "سوپرادمین",
    })
  );

  results.push(
    await upsertStaffSeed({
      username: (process.env.ADMIN_USERNAME || "admin").trim().toLowerCase(),
      password: process.env.ADMIN_PASSWORD || "PouyaAdmin1404",
      role: "admin",
      displayName: "ادمین پلتفرم",
    })
  );

  results.push(
    await upsertStaffSeed({
      username: (process.env.SUPPORT_USERNAME || "support").trim().toLowerCase(),
      password: process.env.SUPPORT_PASSWORD || "PouyaSupport1404",
      role: "support",
      displayName: "پشتیبان",
    })
  );

  results.push(
    await upsertStaffSeed({
      username: (process.env.OPS_USERNAME || "ops").trim().toLowerCase(),
      password: process.env.OPS_PASSWORD || "PouyaOps1404",
      role: "ops",
      displayName: "اپراتور فروش",
    })
  );

  let shop = await prisma.seller.findUnique({ where: { slug: "demo-shop" } });
  if (!shop) {
    shop = await prisma.seller.create({
      data: { slug: "demo-shop", name: "فروشگاه نمونه", isActive: true },
    });
  }

  results.push(
    await upsertStaffSeed({
      username: (process.env.SUPER_SELLER_USERNAME || "superseller")
        .trim()
        .toLowerCase(),
      password: process.env.SUPER_SELLER_PASSWORD || "PouyaSuperSeller1404",
      role: "super_seller",
      displayName: "سوپرفروشنده",
      sellerId: shop.id,
    })
  );

  results.push(
    await upsertStaffSeed({
      username: (process.env.SELLER_USERNAME || "seller").trim().toLowerCase(),
      password: process.env.SELLER_PASSWORD || "PouyaSeller1404",
      role: "seller",
      displayName: "فروشنده",
      sellerId: shop.id,
    })
  );

  const created = results.filter((r) => r.seeded);
  return {
    seeded: created.length > 0,
    username: results[0]?.username || "admin",
    created: created.map((r) => `${r.username} (${r.role})`),
  };
}

export async function optionalAdmin(req, _res, next) {
  try {
    const token = req.cookies?.[cookiePolicy.admin.name];
    if (!token) {
      req.admin = null;
      return next();
    }
    const { adminId } = await verifyAdminToken(token);
    const admin = await prisma.admin.findUnique({
      where: { id: adminId },
      include: { seller: true },
    });
    if (!admin || admin.isActive === false) {
      req.admin = null;
      return next();
    }
    req.admin = serializeStaff(admin);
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

/** Require one or more permissions (ANY match). */
export function requirePermission(...permissions) {
  return (req, _res, next) => {
    if (!req.admin) {
      const err = new Error("Admin authentication required");
      err.status = 401;
      return next(err);
    }
    const ok = permissions.some((p) =>
      roleHasPermission(req.admin.role, p)
    );
    if (!ok) {
      const err = new Error("دسترسی کافی برای این عملیات ندارید");
      err.status = 403;
      return next(err);
    }
    next();
  };
}
