# Pouya Cloud — Software Engineering Overview (Phase 1)

| Field | Value |
| --- | --- |
| **Document** | Architecture & product overview (as implemented) |
| **Version** | 0.3.1 |
| **Updated** | 2026-09-07 |
| **Related** | [`PHASE0_DECISIONS.md`](./PHASE0_DECISIONS.md) · [`../reference/DATABASES.md`](../reference/DATABASES.md) · [`../reference/ROLES_AND_PERMISSIONS.md`](../reference/ROLES_AND_PERMISSIONS.md) |
| **Archive** | [`PHASE1_SOFTWARE_ENGINEERING.full.md`](./PHASE1_SOFTWARE_ENGINEERING.full.md) — long original draft |

---

## 1. Executive summary

**Pouya Cloud** is a **hybrid intelligent marketplace** already running as a modular monolith:

| Capability | Status |
| --- | --- |
| Owned catalog + checkout | Implemented (`catalog.db` + `orders.db`) |
| External offers in search | Implemented (`external.db`; demo/seeded rows — live crawl adapters not yet) |
| NL / semantic search (RAG) | Implemented (local E5 embeddings; SQLite cosine or optional Qdrant) |
| Guest → OTP buyer merge | Implemented (`pc_sid` + `pc_token`) |
| Personalized home | Implemented (first-party events + `/api/home`) |
| Multi-shop staff RBAC | Implemented (`/staff/*`, cookie `pc_admin`) |
| Order lifecycle | Implemented (`pending_approval` → … → `delivered`) |
| Four physical SQLite DBs | Implemented (see §7) |

Ranking preference in smart search: **owned in-stock → owned OOS → external**.

---

## 2. Problem & goals

### Problem

Shoppers bounce between stores, fight rigid keyword filters on fuzzy Persian intent, miss alternatives when stock is empty, and get weak personalization.

### Goals

| Goal | Meaning |
| --- | --- |
| Unify discovery | One search over owned + external |
| Semantic search | NL queries, not only exact keywords |
| Own stock first | Prefer what we can fulfill |
| Progressive auth | Browse as guest; OTP when needed |
| Personalize | Feed from on-site searches, views, cart |
| Real ops roles | Platform + shop staff with scoped permissions |

### Scope (current code)

**In:** owned catalog, semantic search, external offers store + search merge, guest→user merge, personalized feed, alerts, catalog/custom orders, staff portal (superadmin / admin / ops / super-seller / seller / support), product reviews & Q&A.

**Not built yet:** live marketplace crawl workers/adapters, Redis/BullMQ job queues, native apps, paying on third-party sites for the user, PostgreSQL production cutover (schemas are swap-ready).

---

## 3. Runtime topology (as deployed locally)

```text
  Browser (RTL Next.js UI)
       │  http://localhost:3000
       │  /api/*  ──rewrite──►  Express API  http://localhost:4000
       │                              │
       │         ┌────────────────────┼────────────────────┐
       │         ▼                    ▼                    ▼
       │   routes/*            services/*            middleware
       │   (auth, catalog,     (auth, catalog,       guestSession,
       │    orders, admin…)     rag, staff, orders…)  optionalAuth,
       │                                              optionalAdmin
       │                              │
       │         ┌──────────┬─────────┼─────────┬──────────┐
       │         ▼          ▼         ▼         ▼          ▼
       │     users.db  catalog.db  external.db  orders.db  [Qdrant?]
       │     (PII +      (owned      (offers)    (ledger)   optional
       │      staff)      SKUs)                             ANN
```

| Process | Port | Role |
| --- | --- | --- |
| Next.js (`frontend/`) | **3000** | Storefront + staff UI; proxies `/api/*` |
| Express (`backend/src/index.js`) | **4000** | Business logic, Prisma, embeddings |
| Qdrant (optional Compose) | **6333** | ANN vectors when `VECTOR_STORE=qdrant` |

Boot side-effects: catalog seed, staff/demo marketplace seed, warm embedder, ensure product embeddings.

---

## 4. Frontend (Next.js App Router)

Thin client: presentation + cart/signals; ranking and auth rules live on the API.

### Buyer routes

| Route | Purpose |
| --- | --- |
| `/` → `/shop` | Catalog browse |
| `/product/[slug]` | PDP (reviews / Q&A) |
| `/for-you`, home signals | Personalized sections |
| `/cart`, `/checkout/[id]` | Cart → checkout |
| `/auth` | Buyer OTP |
| `/account` | Profile / sessions |
| `/orders`, `/orders/[id]` | Catalog orders |
| `/orders/request/[id]` | Custom-order detail |

### Staff routes (canonical)

| Route | Purpose |
| --- | --- |
| `/staff/login` | Username / password + **role** picker |
| `/staff/apply` | Public super-seller application |
| `/staff/superadmin`, `/staff/admin`, `/staff/ops` | Platform panels |
| `/staff/[shopId]/super-seller\|seller\|support` | Shop-scoped panels |
| `/admin`, `/admin/login` | Legacy redirects → staff |

---

## 5. Backend layout

| Concern | Approach |
| --- | --- |
| Runtime | Node.js, Express 5, ESM |
| Edge middleware | CORS → JSON → cookies → morgan → `guestSession` → `optionalAuth` → `optionalAdmin` |
| Routes | `auth`, `me`, `events`, `catalog` (+ `productSocial`), `feed`, `home`, `orders`, `custom-orders`, `alerts`, `admin` |
| Services | Domain folders under `backend/src/services/` |
| ORM | Four Prisma clients + `prisma` facade in `db.js` |
| Security | Buyer JWT `pc_token`; staff JWT `pc_admin`; OTP rate limits; scrypt staff passwords |

### Service folders (actual)

```text
backend/src/services/
  auth/       otp, session, merge, profile, delivery, authLog, sms/
  staff/      permissions, staffAccounts, credentials, sellerApplications, demoMarketplace
  catalog/    catalogStore, productDetail, seed
  rag/        embeddingService, vectorStore, ragSearch, neural/local embedders,
              intentParser, semanticIntent, recommendations, vectorMath, openaiClient
  orders/     orderLifecycle
  alerts/     alerts
```

### Route prefixes

| Prefix | Responsibility |
| --- | --- |
| `GET /health` | Liveness + DB names |
| `/api/auth` | Buyer OTP |
| `/api/me` | Profile, sessions, export/delete |
| `/api/events` | Behavior events |
| `/api/catalog` | Browse, search, PDP, reviews, Q&A |
| `/api/feed`, `/api/home` | Feed / recommendations |
| `/api/orders`, `/api/custom-orders` | Commerce |
| `/api/alerts` | Watch alerts |
| `/api/admin` | Entire staff panel API |

---

## 6. Authentication (two channels)

### Buyer (progressive)

| Cookie | Role |
| --- | --- |
| `pc_sid` | Guest id (~180d, HttpOnly, SameSite=Lax) |
| `pc_token` | Buyer JWT HS256 (~30d); `jti` ↔ `AuthSession` |

- Identity: exactly one of **email** or **phone** at OTP time (Phase 0).
- On verify: merge guest `DigitalProfile` + `BehaviorEvent` (+ draft alerts) → `User`; rotate `pc_sid`.
- Phone OTP: Melipayamak; email OTP: console stub unless provider set.

| Action | Auth? |
| --- | --- |
| Browse / search / PDP | No |
| Personalized home (cookie) | No |
| Draft alert | Soft |
| Activate alert / order / account | Yes |

### Staff (separate)

| Cookie | Role |
| --- | --- |
| `pc_admin` | Staff JWT `{ sub, role, typ: "staff" }` |

- Username + password (scrypt); login body must include matching **role**.
- Permissions: `backend/src/services/staff/permissions.js` (see reference doc).
- Customers never share `pc_admin`; staff never use buyer OTP.

---

## 7. Four databases (physical SQLite)

Cross-file FKs are **not** enforced by SQLite. Soft ids are stored as strings and hydrated in app code (`backend/src/db/hydrate.js`).

```text
backend/prisma/data/
  users.db      User, AuthSession, DigitalProfile, BehaviorEvent, OtpChallenge,
                Alert, Seller, SellerApplication, Admin
  catalog.db    Product (+ embedding*), ProductReview, ProductQuestion, ProductAnswer
  external.db   ExternalOffer (+ embedding*)
  orders.db     Order, CustomOrderRequest
```

| DB | Why separate |
| --- | --- |
| **users** | PII + staff credentials isolated from catalog writes |
| **catalog** | Owned inventory + social; embeddings for owned SKUs |
| **external** | Offer index can grow / refresh without locking catalog |
| **orders** | Append-heavy ledger; no shared write lock with catalog |

`db.js` exports `usersDb`, `catalogDb`, `externalDb`, `ordersDb`, plus a `prisma.*` facade so call sites stay stable.

Legacy: `prisma/monolith/schema.prisma` + optional `MONOLITH_DATABASE_URL` for one-time split only — **not** used by the running API.

Detail tables: [`../reference/DATABASES.md`](../reference/DATABASES.md).

---

## 8. Catalog, external offers, crawl gap

### Owned products (`catalog.db`)

Sellable SKUs: title, brand, category, price, stock, media, optional `sellerId` → `users.Seller.id`, embedding fields for search.

### External offers (`external.db`)

Normalized discovery rows (`source`, URL, price snapshot, embeddings). Merged into browse/smart-search via `catalogStore` as `source: "external"`. Click-out only — we do **not** checkout on their behalf.

### Crawl engine

**Not implemented as workers/adapters yet.** Demo/seed data (and admin CRUD for external offers) populate `external.db`. Target pipeline (schedule → fetch → parse adapters → upsert → re-embed → alert match) remains the next scale-out step.

---

## 9. Semantic search & vectors

```text
Query → intent parse (rules / optional LLM)
      → embed (neural E5 default | hash | OpenAI if keyed)
      → retrieve (Qdrant ANN or SQLite cosine over JSON vectors)
      → filter + re-rank (owned in-stock boost, affinity, keywords)
      → hydrate product/offer rows → response
```

| Mode | Behavior |
| --- | --- |
| `VECTOR_STORE=sqlite` (default) | In-process cosine over stored JSON embeddings |
| `VECTOR_STORE=qdrant` | HNSW ANN; product rows stay in SQLite; fallback to SQLite if Qdrant is down |

Embedding backend (`EMBED_BACKEND`): default **neural** `Xenova/multilingual-e5-small`; optional OpenAI / hash.

Admin: reindex products, `POST /api/admin/vectors/sync`, `GET /api/admin/vectors/status`.

---

## 10. Recommendations & digital profile

**First-party only** — searches, views, cart, categories on *this* site.

| Signal | Use |
| --- | --- |
| Searches | Personal sections / affinity |
| Product views | Continue browsing / similar |
| Cart adds | Strong purchase intent |
| Categories | Shop filter affinity |

`/api/home` accepts structured `signals` and returns ranked sections. Guest events merge onto the user at OTP verify.

---

## 11. Orders & alerts

### Order lifecycle (`services/orders/orderLifecycle.js`)

```text
pending_approval → awaiting_payment → shipping → delivered
                 ↘ cancelled (from pending_approval / awaiting_payment)
```

- New catalog and custom orders start at **`pending_approval`**.
- Pay only at `awaiting_payment`; platform staff drive status transitions.
- Shop roles manage catalog/Q&A for their shop; **platform** roles manage customer order approval/fulfillment.

### Alerts

Draft → activate (auth) → `active` / `paused`. Matching against crawl/price events is partial; channel delivery depends on SMS/email config.

---

## 12. Staff RBAC (summary)

```text
Platform                         Shop (per Seller)
─────────                        ────────────────
superadmin                       super_seller
   ├── admin                        ├── seller
   └── ops                          └── support
```

| Role | Highlights |
| --- | --- |
| `superadmin` | `*` including `staff:manage` |
| `admin` | Catalog, orders, vectors, seller-app approve — no `staff:manage` |
| `ops` | Catalog + orders + external; no vectors/apps/staff |
| `super_seller` | Shop catalog CRUD + shop staff |
| `seller` | Shop catalog write (no delete) |
| `support` | Shop Q&A answer / order read for shop |

Full matrix: [`../reference/ROLES_AND_PERMISSIONS.md`](../reference/ROLES_AND_PERMISSIONS.md).

---

## 13. UML diagrams (as implemented)

Rendered diagrams live in the PDF (`PHASE1_SOFTWARE_ENGINEERING.pdf`). Below is the same model in text form.

### 13.1 Use cases

**Actors:** Guest · Customer · Platform staff (superadmin/admin/ops) · Shop staff (super-seller/seller/support)

| ID | Use case | Actor |
| --- | --- | --- |
| UC-01 | Browse catalog / open PDP | Guest, Customer |
| UC-02 | Smart (NL) search over owned + external | Guest, Customer |
| UC-03 | Personalized home from first-party signals | Guest, Customer |
| UC-04 | OTP request/verify; merge guest profile | Guest → Customer |
| UC-05 | Place catalog / custom order | Customer |
| UC-06 | Draft/activate alerts; reviews & questions | Customer |
| UC-07 | Approve / advance order lifecycle | Platform staff |
| UC-08 | Catalog CRUD, vectors, seller applications | Platform staff |
| UC-09 | Shop-scoped catalog & Q&A | Shop staff |

```text
  Guest ──────► Browse / PDP, Smart search, Track events, OTP login
  Customer ───► OTP merge, Checkout, Custom order, Alerts / reviews / Q&A
  Platform ───► Approve orders, Manage catalog/vectors, Seller apps / staff
  Shop staff ─► Shop catalog CRUD, Answer Q&A
```

### 13.2 Class diagram (domain)

Four physical DBs; dashed links = soft ids (no cross-file FK):

```text
users.db                          catalog.db
─────────                         ──────────
User ◄── AuthSession              Product (sellerId? → Seller)
 │                                ProductReview (userId → User)
 ├── DigitalProfile               ProductQuestion (userId → User)
 └── OtpChallenge                   └── ProductAnswer (adminId → Admin)
Admin ──► Seller

external.db                       orders.db
───────────                       ─────────
ExternalOffer                     Order (userId → User; items → Product|Offer)
                                  CustomOrderRequest (userId → User)
```

### 13.3 Sequence — OTP + guest merge

```text
Browser → Next → API → AuthSvc → UsersDB → SMS
  | OTP request
  |         POST /api/auth/otp/request
  |                    create challenge + persist
  |                                         send code
  | submit code
  |         POST /otp/verify
  |                    verify + merge guest profile/events
  |                              User + AuthSession
  | ← pc_token set; pc_sid rotated
```

### 13.4 Sequence — smart search (RAG)

```text
Browser → API → Intent → Embed → Vectors → Catalog/External
  | GET /api/catalog/smart-search?q=
  |        parse intent → filters
  |        embed query (E5 / …)
  |        ANN (Qdrant) or cosine (SQLite)
  |        hydrate owned + external rows
  | ← ranked JSON (owned in-stock first)
```

### 13.5 Sequence — order lifecycle

```text
Customer → API → OrdersDB ← AdminAPI ← Staff
  | POST /api/orders  →  pending_approval
  |                      Staff approves → awaiting_payment
  | POST /:id/pay        → shipping
  |                      Staff delivers → delivered
```

### 13.6 Sequence — staff login

```text
StaffUI → API → AdminAuth → UsersDB
  | POST /api/admin/login {username, password, role}
  |           verify scrypt + role match
  | ← Set pc_admin (JWT typ=staff); redirect panelPath
```

---

## 14. Technology stack (actual)

| Layer | Choice |
| --- | --- |
| Frontend | Next.js App Router, Tailwind, RTL |
| Backend | Node.js + Express 5 (modular monolith) |
| Data | **Four** SQLite files via Prisma (Postgres-ready models) |
| Vectors | SQLite JSON **or** Qdrant |
| Embeddings | Local `multilingual-e5-small` (OpenAI optional) |
| Buyer OTP SMS | Melipayamak |
| Staff auth | Username/password + JWT cookie |
| Infra | Docker Compose for Qdrant (optional) |

---

## 15. Delivery status

| Theme | State |
| --- | --- |
| Phase 0 auth / cookies | Done |
| Owned storefront + PDP social | Done |
| Smart search + embeddings | Done |
| Four-DB split | Done |
| Staff portal + seller applications | Done |
| Order lifecycle | Done |
| Live crawl adapters / workers | **Next** |
| Postgres + managed queue | Later |

---

## 16. Non-functional targets

| ID | Category | Target |
| --- | --- | --- |
| NFR-01 | Performance | Search P95 &lt; 1.5s (local/dev) |
| NFR-02 | Scalability | Extract crawl/search workers first |
| NFR-05 | Security | Secrets, separate buyer/staff cookies, OTP limits |
| NFR-06 | Privacy | Export / delete via `/api/me` |
| NFR-08 | i18n | Persian-first, RTL UI |

---

## 17. Risks

| Risk | Mitigation |
| --- | --- |
| External prices stale without crawl | Show “last seen”; add adapters + refresh jobs |
| Weak Persian retrieval | Golden queries; E5 bake-off; optional OpenAI |
| Monolith growth | Keep domain folders; extract crawl/search next |
| Cross-DB soft refs | Hydration helpers; no false FK assumptions |
| Guest merge edge cases | Idempotent merge; session rotation tests |

---

## 18. Where to look in the repo

| Path | What |
| --- | --- |
| `frontend/src/app/` | Buyer + staff pages |
| `backend/src/index.js` | API entry + route mounts |
| `backend/src/routes/` | HTTP surface |
| `backend/src/services/{auth,catalog,rag,staff,orders,alerts}/` | Domain logic |
| `backend/src/db.js` | Multi-DB Prisma facade |
| `backend/prisma/{users,catalog,external,orders}/` | Schemas |
| `docker-compose.yml` | Optional Qdrant |
| `docs/reference/` | Databases & roles (day-to-day) |
| `docs/rag/` | Search pipeline deep dive |
| `docs/deployment/` | Production guide |

Root `README.md` has run instructions (`npm run setup`, `npm run dev` on API + frontend).
