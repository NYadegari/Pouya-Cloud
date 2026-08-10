# Pouya Cloud — Project Overview (Phase 1)

| | |
| --- | --- |
| **What this is** | Short product + engineering overview |
| **Status** | Matches current codebase (Aug 2026) |
| **Related** | Locked auth decisions → [`PHASE0_DECISIONS.md`](./PHASE0_DECISIONS.md) |
| **Long archive** | Old formal SE draft → [`PHASE1_SOFTWARE_ENGINEERING.full.md`](./PHASE1_SOFTWARE_ENGINEERING.full.md) |

---

## 1. What we are building

**Pouya Cloud** is a hybrid shop:

1. Sell our own products.
2. When we don’t have stock, still help the user discover similar options (external offers later).
3. Let users search in **natural Persian** (not only exact keywords).
4. Personalize the home feed from on-site behavior (search, views, cart).
5. Let guests browse first; ask for login only when needed (order / alerts).

---

## 2. Goals (simple)

| Goal | Meaning |
| --- | --- |
| One search box | Owned catalog (+ external later) |
| Semantic search | “لپتاپ دانشجویی سبک زیر ۴۰ ت” works |
| Own stock first | Rank in-stock owned items higher |
| Light auth | Guest cookie → OTP (email **or** phone) |
| Home for *me* | Recommendations from *all* recent signals |

---

## 3. Scope

### In (done or in progress)

- Catalog browse / PDP / cart
- OTP auth + guest merge
- Smart search (RAG + local neural embeddings + Qdrant)
- Personalized home sections
- Orders + admin CRUD
- Draft alerts (activate after login)

### Out (later)

- Full crawl of Digikala / Divar / …
- Third-party sellers on our platform
- Native mobile apps
- Production email OTP provider (phone via Melipayamak is wired)

---

## 4. How the system fits together

```text
Browser (Next.js)
    │  cookies: pc_sid (guest), pc_token (JWT)
    ▼
API (Express + Prisma)
    ├── SQLite  → users, products, orders, events
    ├── Embeddings (E5 local) → product vectors
    └── Qdrant (optional) → fast similarity search
```

- **Product rows** stay in SQLite.
- **Vectors** can live in Qdrant (`VECTOR_STORE=qdrant`) or as JSON in SQLite.
- If Qdrant is down, search falls back to SQLite vectors.

---

## 5. Main features

### Auth
- Identifier: exactly one of email **or** phone
- Method: OTP (no password)
- Guest `pc_sid` merges into user after verify  
→ details in `PHASE0_DECISIONS.md`

### Catalog & search
- Browse + category filters
- Keyword mode or **smart search** (intent + vector retrieval)
- Method label example: `rag+local-neural+qdrant`

### Home personalization
- Client sends recent searches / views / cart / categories
- API returns ranked sections (personal mix, per-search, category, …)

### Orders & admin
- User orders + status timeline
- Admin login (separate cookie) for products & order status
- Reindex embeddings / sync vectors from admin API

---

## 6. Stack (what we actually use)

| Layer | Choice |
| --- | --- |
| Frontend | Next.js |
| Backend | Node.js, Express 5, ESM |
| ORM / DB | Prisma + SQLite (Postgres later if needed) |
| Embeddings | `Xenova/multilingual-e5-small` (local) |
| Vector ANN | Qdrant via Docker Compose |
| SMS OTP | Melipayamak |
| Auth | HttpOnly cookies + JWT |

---

## 7. Data (high level)

| Concept | Role |
| --- | --- |
| User | Account after OTP |
| Guest / DigitalProfile | Behavior before login |
| Product | Catalog + embedding fields |
| Order | Checkout after auth |
| Alert | Watch criteria (draft → active) |
| BehaviorEvent | views, searches, cart adds |

Domain rules worth remembering:

- Rank: **owned in-stock → owned OOS → external**
- Merge guest events onto user at login
- Re-embed a product after admin create/update

---

## 8. Search pipeline (short)

1. Parse intent (category, brand, price hints, keywords).
2. Embed the query (local E5).
3. Retrieve similar products (Qdrant ANN or SQLite cosine).
4. Apply business boosts (stock, category, keywords).
5. Return ranked list + short Persian explanation.

Run Qdrant locally:

```bash
docker compose up -d qdrant
cd backend && npm run vectors:sync
```

---

## 9. What’s next

| Priority | Item |
| --- | --- |
| High | External crawl / price normalize (1–2 sources) |
| Medium | Production email for OTP |
| Medium | E2E tests (auth → search → order) |
| Low | Move full catalog DB to PostgreSQL if ops needs it |

---

## 10. Where to look in the repo

| Path | What |
| --- | --- |
| `backend/src/routes/` | HTTP APIs |
| `backend/src/services/ragSearch.js` | Smart search |
| `backend/src/services/vectorStore.js` | SQLite / Qdrant |
| `backend/src/services/recommendations.js` | Home feed |
| `frontend/src/app/` | Pages |
| `docs/PHASE0_DECISIONS.md` | Locked auth rules |
| `docs/internship report/` | Internship write-up (Persian) |

Root [`README.md`](../README.md) has run instructions and route list.
