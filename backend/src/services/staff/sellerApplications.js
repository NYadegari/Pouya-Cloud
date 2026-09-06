import { prisma } from "../../db.js";
import { hashPassword } from "../../middleware/adminAuth.js";
import {
  PERMISSIONS,
  roleHasPermission,
  serializeStaff,
} from "./permissions.js";
import { generatePassword, generateUsername } from "./credentials.js";
import {
  assertUsername,
  normalizeUsername,
  ensureShopFromName,
  ensureUniqueUsername,
} from "./staffAccounts.js";
import { deliverStaffCredentialsSms } from "../auth/delivery.js";
import { assertIranMobile } from "../auth/sms/melipayamak.js";

function forbid(message, status = 403) {
  const err = new Error(message);
  err.status = status;
  throw err;
}

export { generatePassword, generateUsername };

export async function submitSellerApplication({
  shopName,
  contactName,
  phone,
  email,
  note,
}) {
  const shop = String(shopName || "").trim();
  const contact = String(contactName || "").trim();
  if (shop.length < 2) forbid("نام فروشگاه لازم است", 400);
  if (contact.length < 2) forbid("نام مسئول لازم است", 400);
  const mobile = assertIranMobile(phone);

  const row = await prisma.sellerApplication.create({
    data: {
      shopName: shop,
      contactName: contact,
      phone: mobile,
      email: String(email || "").trim() || null,
      note: String(note || "").trim() || null,
      status: "pending",
    },
  });
  return serializeApplication(row);
}

export async function listSellerApplications({ status } = {}) {
  const where = status ? { status: String(status) } : {};
  const rows = await prisma.sellerApplication.findMany({
    where,
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 100,
  });
  return rows.map(serializeApplication);
}

export async function rejectSellerApplication(actor, id, reason) {
  if (
    !roleHasPermission(actor.role, PERMISSIONS.SELLER_APPS_MANAGE) &&
    !roleHasPermission(actor.role, PERMISSIONS.STAFF_MANAGE)
  ) {
    forbid("اجازه بررسی درخواست سوپرفروشنده را ندارید");
  }
  const existing = await prisma.sellerApplication.findUnique({ where: { id } });
  if (!existing) forbid("درخواست پیدا نشد", 404);
  if (existing.status !== "pending") forbid("این درخواست قبلاً بررسی شده", 400);

  const updated = await prisma.sellerApplication.update({
    where: { id },
    data: {
      status: "rejected",
      reviewedById: actor.id,
      reviewedAt: new Date(),
      rejectReason: String(reason || "").trim() || null,
    },
  });
  return serializeApplication(updated);
}

/**
 * Approve → create Seller + Admin(super_seller) with generated credentials.
 * Plain password returned once in the response; SMS attempted to applicant phone.
 */
export async function approveSellerApplication(actor, id, { username } = {}) {
  if (
    !roleHasPermission(actor.role, PERMISSIONS.SELLER_APPS_MANAGE) &&
    !roleHasPermission(actor.role, PERMISSIONS.STAFF_MANAGE)
  ) {
    forbid("اجازه تأیید درخواست سوپرفروشنده را ندارید");
  }
  const existing = await prisma.sellerApplication.findUnique({ where: { id } });
  if (!existing) forbid("درخواست پیدا نشد", 404);
  if (existing.status !== "pending") forbid("این درخواست قبلاً بررسی شده", 400);

  const shop = await ensureShopFromName(existing.shopName);
  let uname = username
    ? normalizeUsername(username)
    : generateUsername(
        existing.shopName.replace(/[^\w]/g, "").slice(0, 8) || "shop"
      );
  assertUsername(uname);
  await ensureUniqueUsername(uname);

  const password = generatePassword(12);
  const admin = await prisma.admin.create({
    data: {
      username: uname,
      passwordHash: hashPassword(password),
      role: "super_seller",
      displayName: existing.contactName,
      isActive: true,
      sellerId: shop.id,
    },
    include: { seller: true },
  });

  const staff = serializeStaff(admin);
  const updated = await prisma.sellerApplication.update({
    where: { id },
    data: {
      status: "approved",
      reviewedById: actor.id,
      reviewedAt: new Date(),
      createdAdminId: admin.id,
      createdSellerId: shop.id,
    },
  });

  const credentials = {
    username: uname,
    password,
    panelPath: staff.panelPath,
  };

  const sms = await deliverStaffCredentialsSms({
    phone: existing.phone,
    username: uname,
    password,
    panelPath: staff.panelPath,
    shopName: shop.name || existing.shopName,
  });

  return {
    application: serializeApplication(updated),
    admin: staff,
    credentials,
    sms,
  };
}

function serializeApplication(row) {
  return {
    id: row.id,
    shopName: row.shopName,
    contactName: row.contactName,
    phone: row.phone,
    email: row.email,
    note: row.note,
    status: row.status,
    rejectReason: row.rejectReason,
    reviewedAt: row.reviewedAt,
    createdAdminId: row.createdAdminId,
    createdSellerId: row.createdSellerId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
