import { prisma } from "../../db.js";
import { hashPassword } from "../../middleware/adminAuth.js";
import {
  PERMISSIONS,
  PUBLIC_REGISTER_ROLES,
  ROLE_META,
  STAFF_ROLES,
  roleHasPermission,
  serializeStaff,
} from "./permissions.js";

const USERNAME_RE = /^[a-z0-9_]{3,32}$/;
const SHOP_JOIN_ROLES = ["seller", "support"];

export function normalizeUsername(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");
}

function slugify(text) {
  return (
    String(text || "")
      .trim()
      .toLowerCase()
      .replace(/ي/g, "ی")
      .replace(/ك/g, "ک")
      .replace(/\s+/g, "-")
      .replace(/[^\w\u0600-\u06FF-]+/g, "")
      .replace(/-+/g, "-")
      .slice(0, 48) || `shop-${Date.now().toString(36)}`
  );
}

export function assertUsername(username) {
  if (!USERNAME_RE.test(username)) {
    const err = new Error(
      "نام کاربری باید ۳ تا ۳۲ حرف انگلیسی، عدد یا _ باشد"
    );
    err.status = 400;
    throw err;
  }
}

export function assertPassword(password) {
  if (String(password || "").length < 8) {
    const err = new Error("رمز عبور حداقل ۸ کاراکتر باشد");
    err.status = 400;
    throw err;
  }
}

function forbid(message, status = 403) {
  const err = new Error(message);
  err.status = status;
  throw err;
}

export async function ensureUniqueUsername(username) {
  const clash = await prisma.admin.findUnique({ where: { username } });
  if (clash) forbid("این نام کاربری قبلاً گرفته شده است", 409);
}

export async function ensureShopFromName(shopName) {
  const name = String(shopName || "").trim();
  if (name.length < 2) forbid("نام فروشگاه لازم است", 400);
  let slug = slugify(name);
  const taken = await prisma.seller.findUnique({ where: { slug } });
  if (taken) slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
  return prisma.seller.create({
    data: { slug, name, isActive: true },
  });
}

async function ensureShop(shopName) {
  return ensureShopFromName(shopName);
}

export async function listPublicShops() {
  return prisma.seller.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, slug: true },
  });
}

function isPlatformStaffManager(actor) {
  return roleHasPermission(actor?.role, PERMISSIONS.STAFF_MANAGE);
}

function isShopStaffManager(actor) {
  return roleHasPermission(actor?.role, PERMISSIONS.SHOP_STAFF_MANAGE);
}

function pack(row) {
  return {
    ...serializeStaff(row),
    shopName: row.seller?.name || null,
    createdAt: row.createdAt,
  };
}

/**
 * Public self-serve signup.
 * super_seller creates a shop and is active immediately.
 * seller / support pick an existing shop and wait for that shop's super-seller.
 */
export async function registerPublicStaff({
  username,
  password,
  role,
  displayName,
  shopName,
  sellerId,
}) {
  const uname = normalizeUsername(username);
  assertUsername(uname);
  assertPassword(password);
  const r = String(role || "").toLowerCase();
  if (!PUBLIC_REGISTER_ROLES.includes(r)) {
    forbid("این نقش از این پنل قابل ثبت‌نام نیست", 400);
  }
  await ensureUniqueUsername(uname);

  let shop = null;
  let isActive = true;

  if (r === "super_seller") {
    shop = await ensureShop(shopName);
  } else if (SHOP_JOIN_ROLES.includes(r)) {
    const id = String(sellerId || "").trim();
    if (!id) forbid("باید مشخص کنید عضو کدام فروشگاه هستید", 400);
    shop = await prisma.seller.findUnique({ where: { id } });
    if (!shop || shop.isActive === false) {
      forbid("فروشگاه انتخاب‌شده معتبر نیست", 400);
    }
    isActive = false;
  }

  const admin = await prisma.admin.create({
    data: {
      username: uname,
      passwordHash: hashPassword(password),
      role: r,
      displayName: String(displayName || "").trim() || uname,
      isActive,
      sellerId: shop?.id || null,
    },
    include: { seller: true },
  });
  return {
    ...pack(admin),
    pendingApproval: !isActive,
  };
}

export async function createManagedStaff(actor, {
  username,
  password,
  role,
  displayName,
  shopName,
  sellerId,
  isActive = true,
  generateCredentials = false,
}) {
  const r = String(role || "").toLowerCase();
  if (!STAFF_ROLES.includes(r)) forbid("نقش نامعتبر است", 400);

  const platform = isPlatformStaffManager(actor);
  let shopId = sellerId || null;

  if (!platform) {
    if (!isShopStaffManager(actor) || !actor.sellerId) {
      forbid("اجازه ساخت حساب ندارید");
    }
    if (!SHOP_JOIN_ROLES.includes(r)) {
      forbid("سوپرفروشنده فقط فروشنده و پشتیبان فروشگاه خودش را می‌سازد");
    }
    shopId = actor.sellerId;
  } else {
    // Platform managers may create admin/ops/superadmin without shop;
    // shop roles need a shop.
    if (r === "seller" || r === "super_seller" || r === "support") {
      if (sellerId) {
        const shop = await prisma.seller.findUnique({ where: { id: sellerId } });
        if (!shop) forbid("فروشگاه پیدا نشد", 400);
        shopId = shop.id;
      } else if (r === "super_seller" || r === "seller") {
        const shop = await ensureShop(shopName || displayName || "shop");
        shopId = shop.id;
      }
    } else if (!["superadmin", "admin", "ops"].includes(r)) {
      forbid("نقش نامعتبر است", 400);
    }
  }

  let uname;
  let plainPassword;
  if (generateCredentials) {
    const { generatePassword, generateUsername } = await import(
      "./credentials.js"
    );
    uname = username
      ? normalizeUsername(username)
      : generateUsername(
          r === "support"
            ? "support"
            : r === "ops"
              ? "ops"
              : r === "admin"
                ? "admin"
                : r === "superadmin"
                  ? "super"
                  : r === "super_seller"
                    ? "sseller"
                    : "seller"
        );
    assertUsername(uname);
    await ensureUniqueUsername(uname);
    plainPassword = password || generatePassword(12);
  } else {
    uname = normalizeUsername(username);
    assertUsername(uname);
    assertPassword(password);
    await ensureUniqueUsername(uname);
    plainPassword = password;
  }

  const admin = await prisma.admin.create({
    data: {
      username: uname,
      passwordHash: hashPassword(plainPassword),
      role: r,
      displayName: String(displayName || "").trim() || uname,
      isActive: Boolean(isActive),
      sellerId: shopId,
    },
    include: { seller: true },
  });

  const packed = pack(admin);
  if (generateCredentials) {
    return {
      ...packed,
      credentials: {
        username: uname,
        password: plainPassword,
        panelPath: packed.panelPath,
      },
    };
  }
  return packed;
}

export async function listStaff(actor) {
  const platform = isPlatformStaffManager(actor);
  if (!platform && !isShopStaffManager(actor)) {
    forbid("دسترسی فهرست کارکنان را ندارید");
  }

  const where = platform
    ? {}
    : {
        sellerId: actor.sellerId || "__none__",
        role: { in: SHOP_JOIN_ROLES },
      };

  const rows = await prisma.admin.findMany({
    where,
    orderBy: [{ isActive: "asc" }, { createdAt: "desc" }],
    include: { seller: true },
  });
  return rows.map(pack);
}

export async function updateStaff(actor, id, { isActive, role, displayName }) {
  const existing = await prisma.admin.findUnique({ where: { id } });
  if (!existing) forbid("حساب پیدا نشد", 404);

  const platform = isPlatformStaffManager(actor);
  if (!platform) {
    if (!isShopStaffManager(actor)) forbid("اجازه تغییر این حساب را ندارید");
    if (existing.sellerId !== actor.sellerId) {
      forbid("فقط کارکنان فروشگاه خودتان را می‌توانید تأیید کنید");
    }
    if (!SHOP_JOIN_ROLES.includes(existing.role)) {
      forbid("این نقش در اختیار سوپرفروشنده نیست");
    }
    if (role && !SHOP_JOIN_ROLES.includes(String(role).toLowerCase())) {
      forbid("سوپرفروشنده فقط نقش فروشنده یا پشتیبان را می‌تواند بدهد");
    }
  }

  const data = {};
  if (typeof isActive === "boolean") {
    if (isActive === false && existing.role === "superadmin") {
      const activeSupers = await prisma.admin.count({
        where: { role: "superadmin", isActive: true },
      });
      if (activeSupers <= 1) {
        forbid("نمی‌توان آخرین سوپرادمین را غیرفعال کرد", 400);
      }
    }
    data.isActive = isActive;
  }
  if (role) {
    const r = String(role).toLowerCase();
    if (!STAFF_ROLES.includes(r)) forbid("نقش نامعتبر است", 400);
    data.role = r;
  }
  if (displayName !== undefined) {
    data.displayName = String(displayName || "").trim() || existing.username;
  }
  const updated = await prisma.admin.update({
    where: { id },
    data,
    include: { seller: true },
  });
  return pack(updated);
}

export function roleCatalog(actor) {
  const platform = isPlatformStaffManager(actor);
  const keys = platform ? STAFF_ROLES : SHOP_JOIN_ROLES;
  return keys.map((key) => ({
    key,
    labelFa: ROLE_META[key]?.labelFa || key,
    descriptionFa: ROLE_META[key]?.descriptionFa || "",
    public: PUBLIC_REGISTER_ROLES.includes(key),
  }));
}
