/** Map URL role slug → DB role key */
export const STAFF_ROLE_SLUGS: Record<string, string> = {
  superadmin: "superadmin",
  admin: "admin",
  ops: "ops",
  "super-seller": "super_seller",
  seller: "seller",
  support: "support",
};

export function roleFromSlug(slug: string): string | null {
  return STAFF_ROLE_SLUGS[String(slug || "").toLowerCase()] || null;
}

export function isShopRole(role: string): boolean {
  return ["super_seller", "seller", "support"].includes(role);
}
