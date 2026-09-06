# Four-database layout

Pouya Cloud stores data in **four SQLite files**. SQLite cannot enforce foreign keys across files, so relations that cross a boundary are stored as plain id strings and hydrated in application code (`backend/src/db/hydrate.js`).

```
prisma/data/
  users.db      خریداران، کارکنان، فروشنده‌ها، درخواست سوپرفروشنده، نشست‌ها، OTP، هشدارها
  catalog.db    محصولات داخلی (موجودی پویا) + دیدگاه و پرسش‌وپاسخ
  external.db   پیشنهادهای خارجی / کرال‌شده
  orders.db     سفارش‌ها و درخواست سفارش سفارشی
```

## Why split

- Catalog crawl/ingest can grow independently of checkout.
- User/PII (buyers + staff) stays isolated from product embeddings.
- Orders are an append-heavy ledger and should not share a lock with catalog writes.

## Identity map (no cross-DB FK)

| Field | Lives in | Points to |
|-------|----------|-----------|
| `Product.sellerId` | catalog | `users.Seller.id` |
| `ProductReview.userId` | catalog | `users.User.id` |
| `ProductQuestion.userId` | catalog | `users.User.id` |
| `ProductAnswer.adminId` | catalog | `users.Admin.id` |
| `Order.userId` | orders | `users.User.id` |
| `CustomOrderRequest.userId` | orders | `users.User.id` |
| `Order.items[].productId` | orders JSON | `catalog.Product.id` or `external.ExternalOffer.id` |
| `SellerApplication` | users | pending → creates `Seller` + `Admin(super_seller)` on approve |

Staff roles, portal URLs, and demo accounts: [`ROLES_AND_PERMISSIONS.md`](./ROLES_AND_PERMISSIONS.md).

## Clients

`backend/src/db.js` exports `usersDb`, `catalogDb`, `externalDb`, `ordersDb`, plus a `prisma` facade so existing `prisma.product` / `prisma.user` calls keep working.

Search/browse merges internal products and external offers via `catalogStore.js`. Checkout of **owned** stock still uses the catalog DB only.

## Commands

```bash
cd backend
npm run db:setup    # prisma generate + db push for all four
npm run db:split    # one-time copy from prisma/dev.db
```
