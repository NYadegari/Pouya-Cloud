# Pouya Cloud

Hybrid marketplace — Phase 0/1 focuses on **User Management** (guest cookie + OTP via email **or** phone).

## Structure

| Path | Role |
| --- | --- |
| `backend/` | Node.js Express API + Prisma (SQLite) |
| `frontend/` | Next.js dark UI |
| `docs/` | Architecture, reference, deployment, reports — see [`docs/README.md`](docs/README.md) |

## Phase 0 decisions (locked)

- **Identifier:** exactly one of `email` or `phone`
- **Auth:** OTP to that channel, then verify code
- **Guest:** first-party cookie `pc_sid` (HttpOnly, SameSite=Lax, 180d)
- **Auth session:** HttpOnly JWT cookie `pc_token` (30d)
- **Merge:** after verify, guest profile + behavior events attach to user

## Run locally

```bash
# API
cd backend
npm install --registry https://registry.npmjs.org/
npm run setup
npm run dev
# → http://localhost:4000

# Web (new terminal)
cd frontend
npm install --registry https://registry.npmjs.org/
npm run dev
# → http://localhost:3000
```

Open `http://localhost:3000/auth`. OTP is delivered by SMS/email; set `OTP_EXPOSE_DEV_CODE=true` only if you need the code in the API response for local debugging.

### Melipayamak SMS (phone OTP)

Based on [melipayamak-node](https://github.com/Melipayamak/melipayamak-node). Put these in `backend/.env`:

| Variable | Required | Description |
| --- | --- | --- |
| `MELIPAYAMAK_USERNAME` | yes | Panel username |
| `MELIPAYAMAK_PASSWORD` | yes | Panel password / API password |
| `MELIPAYAMAK_BODY_ID` | recommended | Pattern id for shared service OTP (`sendByBaseNumber`) |
| `MELIPAYAMAK_FROM` | alternative | Dedicated sender line if not using bodyId |
| `MELIPAYAMAK_OTP_TEXT` | optional | Text for plain send; use `{code}` |

Without credentials, phone OTP falls back to console in development.

### Vector store (Qdrant ANN)

Product metadata stays in SQLite; dense embeddings can live in **Qdrant** for scalable similarity search (HNSW). Without Qdrant, the API keeps using JSON vectors in SQLite.

```bash
# Start Qdrant
docker compose up -d qdrant
# → http://127.0.0.1:6333

cd backend
# VECTOR_STORE=qdrant in .env
npm run vectors:sync
```

| Variable | Default | Description |
| --- | --- | --- |
| `VECTOR_STORE` | `sqlite` | `sqlite` or `qdrant` |
| `QDRANT_URL` | `http://127.0.0.1:6333` | Qdrant REST URL |
| `QDRANT_COLLECTION` | `pouya_products` | Collection name |
| `QDRANT_API_KEY` | — | Optional API key |

Admin: `GET /api/admin/vectors/status`, `POST /api/admin/vectors/sync`. Smart-search method suffix includes `+qdrant` when ANN is active.

## Useful API routes

### Auth (Phase 3 — OTP, no password)
- `POST /api/auth/otp/request` `{ "email": "…" }` or `{ "phone": "…" }`
- `POST /api/auth/otp/verify` `{ "email"|"phone", "code" }` — find-or-create + merge + rotate guest cookie
- `POST /api/auth/register` `{ "email"|"phone", "code" }` — new accounts only (`409` if exists)
- `POST /api/auth/login` `{ "email"|"phone", "code" }` — existing accounts only (`404` if missing)
- `POST /api/auth/logout`
- `GET /api/me`

### Public (Phase 4)
- `GET /api/catalog/browse`
- `GET /api/catalog/search?q=` (default: RAG + vector; `mode=keyword` for exact)
- `GET /api/catalog/smart-search?q=` (natural-language intent + vector retrieval)
- `GET /api/catalog/categories`
- `GET /api/catalog/products/:idOrSlug`
- `GET /api/feed`
- `POST /api/alerts` — draft alert (guest OK)
- `POST /api/events` `{ "type": "product_viewed", "payload": {} }`

### Admin
- `POST /api/admin/login` — username + password
- `POST /api/admin/logout`
- `GET /api/admin/me`
- `GET /api/admin/products` / `POST` / `PATCH` / `DELETE`
- `GET /api/admin/orders` / `PATCH /api/admin/orders/:id` (status)
- UI: `/admin/login` and `/admin`

### Home & orders
- `GET /api/home` — personalized sections from search/cart/orders
- `GET /api/orders` / `GET /api/orders/:id` / `POST /api/orders/:id/cancel`
- UI: `/` home, `/shop` catalog, `/orders` history
- `POST /api/orders`, `GET /api/orders` — `requireAuth`
- `POST /api/custom-orders`, `GET /api/custom-orders` — `requireAuth`
- `POST /api/alerts/:id/activate` — `requireAuth` (enable SMS/Email)

### Account (Phase 5)
- `PATCH /api/me` `{ "preferences": { … } }`
- `POST /api/me/identity/request` + `POST /api/me/identity/confirm`
- `GET /api/me/sessions`, `DELETE /api/me/sessions/:id`, `POST /api/me/sessions/revoke-all`
- `GET /api/me/export`, `DELETE /api/me`

