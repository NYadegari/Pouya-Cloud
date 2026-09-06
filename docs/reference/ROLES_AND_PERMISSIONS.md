# Roles & Permissions — Pouya Cloud

Hybrid marketplace: owned catalog + external discovery. Identities live in the **users** database; staff roles are a field on `Admin`.

Canonical code: `backend/src/services/staff/permissions.js`  
Related: [`DATABASES.md`](./DATABASES.md) · demo seed: `backend/src/services/staff/demoMarketplace.js`

---

## 1. Actors

| Actor | Persian | Kind | Auth | Database |
|-------|---------|------|------|----------|
| **Guest** | مهمان | Public | Cookie `pc_sid` | `DigitalProfile` in users DB |
| **Customer** | خریدار | End-user | OTP → `User` JWT | `User` in users DB |
| **Seller** | فروشنده | Shop staff | Username/password | `Admin` + `Seller` |
| **Super-seller** | سوپرفروشنده | Shop staff | Username/password | `Admin` + `Seller` |
| **Support** | پشتیبان | Shop staff | Username/password | `Admin` + `Seller` |
| **Ops** | اپراتور | Platform staff | Username/password | `Admin` |
| **Admin** | ادمین | Platform staff | Username/password | `Admin` |
| **Superadmin** | سوپرادمین | Platform staff | Username/password | `Admin` |

Customers never share the staff cookie (`pc_admin`). Staff never use customer OTP auth.

---

## 2. Two hierarchies

```
Platform                         Shop (per Seller)
─────────                        ────────────────
superadmin                       super_seller
   └── admin                        ├── seller
   └── ops                          └── support
```

- **Platform** roles (`superadmin`, `admin`, `ops`) have no `sellerId`.
- **Shop** roles (`super_seller`, `seller`, `support`) always belong to one `Seller` (`Admin.sellerId`).
- Ops is **not** under a super-seller; it is platform operations.
- Shop support is **shop-scoped** (Q&A / orders for that shop’s catalog), not a platform role.

---

## 3. Goals of each role

### Guest
Browse, smart search, cookie-backed personalized feed. Cannot order / review / ask.

### Customer (خریدار)
Profile, cart checkout, text custom-orders, reviews, product questions, alerts. No staff panels.

### Seller (فروشنده)
Write/read own shop catalog; read shop orders / Q&A / reviews. No product delete, no staff management, no vector reindex.

### Super-seller (سوپرفروشنده)
Full shop catalog (including delete), order status, shop staff (`seller` + `support`) with generated credentials. Sees only products where `Product.sellerId` = their shop.

### Support (پشتیبان)
Answer Q&A, read reviews, read/update orders for the shop. No catalog write.

### Ops (اپراتور)
Platform catalog CRUD, **order approval & fulfillment** (only platform roles see orders), read Q&A/reviews, external offers. No staff management, no seller-application approval.

### Admin (ادمین)
Ops + Support capabilities at platform scope + vector reindex + **approve/reject super-seller applications**. **Not** `staff:manage` (cannot create other admins).

### Superadmin (سوپرادمین)
Everything, including creating/disabling platform staff (`admin`, `ops`) and viewing the demo credential roster.

Shop roles (**seller / super-seller / support**) do **not** manage customer orders — only products and shop Q&A/reviews.

---

## 4. Staff portal (URLs & flows)

Staff UI is **separate** from customer `/auth` (OTP).

| Surface | Path |
|---------|------|
| Staff login (pick role → username/password) | `/staff/login` |
| Public super-seller application | `/staff/apply` |
| Platform panels | `/staff/superadmin`, `/staff/admin`, `/staff/ops` |
| Shop panels | `/staff/[shopId]/super-seller`, `…/seller`, `…/support` |
| Legacy redirects | `/admin`, `/admin/login` → staff routes |

### How accounts are created

| Who | How they get an account |
|-----|-------------------------|
| Superadmin / admin / ops | Created by **superadmin** in staff panel (generated username/password) |
| Super-seller | Public form `/staff/apply` (**mobile required**) → **admin or superadmin** approves → system creates `Seller` + `Admin(super_seller)` + one-time credentials, then **SMS** to applicant (`MELIPAYAMAK_FROM`) |
| Seller / support | Created by that shop’s **super-seller** (generated credentials) |

Self-serve `/admin/register` is disabled (`PUBLIC_REGISTER_ROLES = []`).

Login **requires** matching `role` in the request body to the account’s role in DB.

---

## 5. Permission catalog

| Permission | Meaning |
|------------|---------|
| `products:read` / `write` / `delete` | Internal catalog |
| `external:read` / `write` | Crawled offers DB |
| `orders:read` / `update` | Checkout + custom-order ledger |
| `qa:read` / `qa:answer` | Product Q&A |
| `reviews:read` | Customer reviews |
| `vectors:manage` | Reindex / Qdrant |
| `staff:manage` | Platform staff accounts (superadmin) |
| `shop_staff:manage` | Shop seller/support accounts (super-seller) |
| `seller_apps:manage` | Approve/reject super-seller applications (admin + superadmin) |
| `meta:read` | Categories / panel metadata |
| `*` | All (superadmin) |

---

## 6. Role → permission matrix

| Permission | Customer | Seller | Super-seller | Support | Ops | Admin | Superadmin |
|------------|:--------:|:------:|:------------:|:-------:|:---:|:-----:|:----------:|
| Storefront buy / review / ask | ✅ | — | — | — | — | — | — |
| `products:read` | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `products:write` | — | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ |
| `products:delete` | — | ❌ | ✅ | ❌ | ✅ | ✅ | ✅ |
| `orders:read` | own | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ |
| `orders:update` | limited | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ |
| `qa:answer` | ❌ | ❌ | ❌ | ✅ | ❌ | ✅ | ✅ |
| `reviews:read` | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `vectors:manage` | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| `staff:manage` | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| `shop_staff:manage` | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ✅ |
| `seller_apps:manage` | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| `external:write` | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ |

### Shop scoping (enforced for shop roles)

- Admin product list / create / get / **PATCH** / **DELETE**: shop staff limited to `Product.sellerId = Admin.sellerId` (403 otherwise).
- Admin questions & reviews inbox: same product filter.
- Product detail / browse expose `seller: { id, name, slug }` for the storefront.

---

## 7. Data model notes

| Model | DB | Role |
|-------|-----|------|
| `User` | users | Customers (OTP) |
| `Admin` | users | All staff (`role` + optional `sellerId`) |
| `Seller` | users | Shop / vendor row (`slug`, `name`) |
| `SellerApplication` | users | Pending super-seller requests |
| `Product.sellerId` | catalog | Soft link → `Seller.id` |

---

## 8. Demo / seed accounts (dev)

Platform:

| Username | Role | Password |
|----------|------|----------|
| `superadmin` | superadmin | `PouyaSuperAdmin1404` |
| `admin` | admin | `PouyaAdmin1404` |
| `ops` | ops | `PouyaOps1404` |

Shops (examples — full list in staff panel → **نام کاربری و رمز دمو**):

| Username | Role | Shop | Password |
|----------|------|------|----------|
| `ss_apple` | super_seller | فروشگاه اپل پویا | `PouyaAppleSS1404` |
| `seller_apple` | seller | فروشگاه اپل پویا | `PouyaAppleSeller1404` |
| `support_apple` | support | فروشگاه اپل پویا | `PouyaAppleSupport1404` |
| `ss_samsung` | super_seller | هاب سامسونگ | `PouyaSamsungSS1404` |
| `ss_xiaomi` | super_seller | مرکز شیائومی | `PouyaXiaomiSS1404` |
| `superseller` | super_seller | فروشگاه نمونه | `PouyaSuperSeller1404` |
| `seller` | seller | فروشگاه نمونه | `PouyaSeller1404` |
| `support` | support | فروشگاه نمونه | `PouyaSupport1404` |

Catalog products are attributed by brand (Apple / Samsung / Xiaomi / other → demo shop). Demo reviews & Q&A are seeded on boot via `ensureDemoMarketplace()`.

API for platform managers: `GET /api/admin/staff-roster`.

**Change all passwords in production.**

---

## 9. Security model

1. Separate cookies: customer ≠ staff.
2. Staff JWT: `{ sub, role, typ: "staff" }`.
3. `optionalAdmin` → `requireAdmin` → `requirePermission`.
4. Login checks role hint against DB role.
5. Inactive staff cannot use the panel.
6. Q&A answers store `adminId` (staff), never customer `userId`.
7. Generated credentials are shown **once** in the UI after create/approve; demo roster passwords are only for seed accounts.
8. Cross-DB ids are hydrated in `backend/src/db/hydrate.js` (no SQLite FKs across files).
