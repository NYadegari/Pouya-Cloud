# Roles & Permissions — Pouya Cloud

Hybrid marketplace: owned catalog + external discovery. Identities live in the **users** database; staff roles are a field on `Admin`.

See also `docs/DATABASES.md`.

---

## 1. Actors

| Actor | Persian | Kind | Auth | Database |
|-------|---------|------|------|----------|
| **Guest** | مهمان | Public | Cookie `pc_sid` | `DigitalProfile` in users DB |
| **Customer** | خریدار | End-user | OTP → `User` JWT | `User` in users DB |
| **Seller** | فروشنده | Staff | Username/password | `Admin` + `Seller` in users DB |
| **Super-seller** | سوپرفروشنده | Staff | Username/password | `Admin` + `Seller` (may have children) |
| **Support** | پشتیبان | Staff | Username/password | `Admin` |
| **Ops** | اپراتور | Staff | Username/password | `Admin` |
| **Admin** | ادمین | Staff | Username/password | `Admin` |
| **Superadmin** | سوپرادمین | Staff | Username/password | `Admin` |

Customers never share the staff cookie (`pc_admin`).

---

## 2. Goals of each role

### Guest
Browse, smart search, cookie-backed personalized feed. Cannot order / review / ask.

### Customer (خریدار)
Profile, checkout, reviews, product questions, alerts. No `/admin`.

### Seller (فروشنده)
Own-shop catalog write + read own orders. No vector reindex, no staff admin, no Q&A answers.

### Super-seller (سوپرفروشنده)
Seller plus delete products and update order status (shop tree later via `Seller.parentId`).

### Support (پشتیبان)
Answer Q&A, read reviews, read/update orders. No catalog write.

### Ops (اپراتور)
Owned-catalog CRUD, order fulfillment, read Q&A. No staff management.

### Admin (ادمین)
Ops + Support + vector reindex + external-offer ingest. **Not** `staff:manage`.

### Superadmin (سوپرادمین)
Everything, including staff lifecycle.

---

## 3. Permission catalog

| Permission | Meaning |
|------------|---------|
| `products:read` / `write` / `delete` | Internal catalog |
| `external:read` / `write` | Crawled offers DB |
| `orders:read` / `update` | Checkout ledger |
| `qa:read` / `qa:answer` | Product Q&A |
| `reviews:read` | Customer reviews |
| `vectors:manage` | Reindex / Qdrant |
| `staff:manage` | Staff accounts (superadmin) |
| `meta:read` | Categories / panel metadata |
| `*` | All (superadmin) |

---

## 4. Role → permission matrix

| Permission | Customer | Seller | Super-seller | Support | Ops | Admin | Superadmin |
|------------|:--------:|:------:|:------------:|:-------:|:---:|:-----:|:----------:|
| Storefront buy / review / ask | ✅ | — | — | — | — | — | — |
| `products:read` | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `products:write` | — | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ |
| `products:delete` | — | ❌ | ✅ | ❌ | ✅ | ✅ | ✅ |
| `orders:read` | own | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `orders:update` | cancel pending | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `qa:answer` | ❌ | ❌ | ❌ | ✅ | ❌ | ✅ | ✅ |
| `vectors:manage` | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| `staff:manage` | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| `external:write` | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ |

Per-seller row isolation (`Product.sellerId`) is stored but not yet enforced in every query.

---

## 5. Seed accounts (dev)

| Username | Role | Password env / fallback |
|----------|------|-------------------------|
| `superadmin` | superadmin | `SUPERADMIN_PASSWORD` / `PouyaSuperAdmin1404` |
| `admin` | admin | `ADMIN_PASSWORD` / `PouyaAdmin1404` |
| `support` | support | `SUPPORT_PASSWORD` / `PouyaSupport1404` |
| `ops` | ops | `OPS_PASSWORD` / `PouyaOps1404` |
| `superseller` | super_seller | `SUPER_SELLER_PASSWORD` / `PouyaSuperSeller1404` |
| `seller` | seller | `SELLER_PASSWORD` / `PouyaSeller1404` |

Change passwords in production.

---

## 6. Security model

1. Separate cookies: customer ≠ staff.
2. Staff JWT: `{ sub, role, typ: "staff" }`.
3. `optionalAdmin` → `requireAdmin` → `requirePermission`.
4. Inactive staff cannot use existing tokens.
5. Q&A answers store `adminId` (staff), never customer `userId`.
6. Cross-DB ids are hydrated in `backend/src/db/hydrate.js` (no SQLite FKs across files).
