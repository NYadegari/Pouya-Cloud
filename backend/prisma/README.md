# Prisma schemas

Pouya Cloud uses **four SQLite databases** (no cross-file foreign keys).

| Folder | Env var | File | Contents |
|--------|---------|------|----------|
| `users/` | `USERS_DATABASE_URL` | `prisma/data/users.db` | Buyers (`User`), staff (`Admin`), sellers (`Seller`), sessions, OTP, alerts, behavior |
| `catalog/` | `CATALOG_DATABASE_URL` | `prisma/data/catalog.db` | Internal / owned products + reviews & Q&A |
| `external/` | `EXTERNAL_DATABASE_URL` | `prisma/data/external.db` | Crawled / marketplace offers |
| `orders/` | `ORDERS_DATABASE_URL` | `prisma/data/orders.db` | Checkout orders + custom-order requests |
| `monolith/` | `MONOLITH_DATABASE_URL` | `prisma/dev.db` | Read-only copy of the old single schema (migration only) |

```bash
npm run db:setup    # generate clients + db push (all four)
npm run db:split    # copy data from prisma/dev.db into the four files
```

See `docs/reference/DATABASES.md`.
