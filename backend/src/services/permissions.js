/**
 * Staff + customer permission model for Pouya Cloud.
 * See docs/ROLES_AND_PERMISSIONS.md
 */

export const STAFF_ROLES = [
  "superadmin",
  "admin",
  "support",
  "ops",
  "super_seller",
  "seller",
];

/** Roles that can self-register on /admin/register (not platform owners). */
export const PUBLIC_REGISTER_ROLES = [
  "support",
  "ops",
  "super_seller",
  "seller",
];

export function publicRegisterRoles() {
  return PUBLIC_REGISTER_ROLES.map((key) => {
    const meta = ROLE_META[key];
    const shopMode =
      key === "super_seller" ? "create" : key === "seller" || key === "support" ? "pick" : "none";
    return {
      key,
      labelFa: meta?.labelFa || key,
      descriptionFa: meta?.descriptionFa || "",
      shopMode,
      pendingApproval: shopMode === "pick",
    };
  });
}

export const ROLE_META = {
  superadmin: {
    key: "superadmin",
    labelFa: "سوپرادمین",
    descriptionFa: "مالک پلتفرم — همه دسترسی‌ها از جمله مدیریت کارکنان",
    defaultTab: "products",
  },
  admin: {
    key: "admin",
    labelFa: "ادمین",
    descriptionFa: "دسترسی کامل عملیاتی پلتفرم",
    defaultTab: "products",
  },
  support: {
    key: "support",
    labelFa: "پشتیبان",
    descriptionFa: "پشتیبان یک فروشگاه — پس از تأیید سوپرفروشنده همان فروشگاه",
    defaultTab: "social",
  },
  ops: {
    key: "ops",
    labelFa: "اپراتور",
    descriptionFa: "کاتالوگ خودی و وضعیت سفارش",
    defaultTab: "products",
  },
  super_seller: {
    key: "super_seller",
    labelFa: "سوپرفروشنده",
    descriptionFa: "مدیر فروشگاه و فروشندگان زیرمجموعه",
    defaultTab: "products",
  },
  seller: {
    key: "seller",
    labelFa: "فروشنده",
    descriptionFa: "فروشنده عادی یک فروشگاه — پس از تأیید سوپرفروشنده",
    defaultTab: "products",
  },
};

/** Permission strings used by requirePermission() */
export const PERMISSIONS = {
  PRODUCTS_READ: "products:read",
  PRODUCTS_WRITE: "products:write",
  PRODUCTS_DELETE: "products:delete",
  ORDERS_READ: "orders:read",
  ORDERS_UPDATE: "orders:update",
  QA_READ: "qa:read",
  QA_ANSWER: "qa:answer",
  REVIEWS_READ: "reviews:read",
  VECTORS_MANAGE: "vectors:manage",
  STAFF_MANAGE: "staff:manage",
  SHOP_STAFF_MANAGE: "shop_staff:manage",
  META_READ: "meta:read",
  EXTERNAL_READ: "external:read",
  EXTERNAL_WRITE: "external:write",
};

const ROLE_PERMISSIONS = {
  superadmin: ["*"],
  admin: [
    PERMISSIONS.PRODUCTS_READ,
    PERMISSIONS.PRODUCTS_WRITE,
    PERMISSIONS.PRODUCTS_DELETE,
    PERMISSIONS.ORDERS_READ,
    PERMISSIONS.ORDERS_UPDATE,
    PERMISSIONS.QA_READ,
    PERMISSIONS.QA_ANSWER,
    PERMISSIONS.REVIEWS_READ,
    PERMISSIONS.VECTORS_MANAGE,
    PERMISSIONS.META_READ,
    PERMISSIONS.EXTERNAL_READ,
    PERMISSIONS.EXTERNAL_WRITE,
  ],
  support: [
    PERMISSIONS.PRODUCTS_READ,
    PERMISSIONS.ORDERS_READ,
    PERMISSIONS.ORDERS_UPDATE,
    PERMISSIONS.QA_READ,
    PERMISSIONS.QA_ANSWER,
    PERMISSIONS.REVIEWS_READ,
    PERMISSIONS.META_READ,
    PERMISSIONS.EXTERNAL_READ,
  ],
  ops: [
    PERMISSIONS.PRODUCTS_READ,
    PERMISSIONS.PRODUCTS_WRITE,
    PERMISSIONS.PRODUCTS_DELETE,
    PERMISSIONS.ORDERS_READ,
    PERMISSIONS.ORDERS_UPDATE,
    PERMISSIONS.QA_READ,
    PERMISSIONS.REVIEWS_READ,
    PERMISSIONS.META_READ,
    PERMISSIONS.EXTERNAL_READ,
    PERMISSIONS.EXTERNAL_WRITE,
  ],
  super_seller: [
    PERMISSIONS.PRODUCTS_READ,
    PERMISSIONS.PRODUCTS_WRITE,
    PERMISSIONS.PRODUCTS_DELETE,
    PERMISSIONS.ORDERS_READ,
    PERMISSIONS.ORDERS_UPDATE,
    PERMISSIONS.QA_READ,
    PERMISSIONS.REVIEWS_READ,
    PERMISSIONS.META_READ,
    PERMISSIONS.SHOP_STAFF_MANAGE,
  ],
  seller: [
    PERMISSIONS.PRODUCTS_READ,
    PERMISSIONS.PRODUCTS_WRITE,
    PERMISSIONS.ORDERS_READ,
    PERMISSIONS.QA_READ,
    PERMISSIONS.REVIEWS_READ,
    PERMISSIONS.META_READ,
  ],
};

export function normalizeStaffRole(role) {
  const r = String(role || "admin").toLowerCase();
  return STAFF_ROLES.includes(r) ? r : "admin";
}

export function permissionsForRole(role) {
  const key = normalizeStaffRole(role);
  return ROLE_PERMISSIONS[key] || [];
}

export function roleHasPermission(role, permission) {
  if (!permission) return true;
  const list = permissionsForRole(role);
  if (list.includes("*")) return true;
  if (list.includes(permission)) return true;
  const [resource] = String(permission).split(":");
  if (resource && list.includes(`${resource}:*`)) return true;
  return false;
}

export function serializeStaff(admin) {
  if (!admin) return null;
  const role = normalizeStaffRole(admin.role);
  const meta = ROLE_META[role];
  return {
    id: admin.id,
    username: admin.username,
    displayName: admin.displayName || admin.username,
    role,
    roleLabel: meta?.labelFa || role,
    isActive: admin.isActive !== false,
    sellerId: admin.sellerId || null,
    shopName: admin.seller?.name || null,
    permissions: permissionsForRole(role),
    defaultTab: meta?.defaultTab || "products",
  };
}
