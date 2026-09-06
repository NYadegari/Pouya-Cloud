# Pouya Cloud — Software Engineering Overview (Phase 1)

| Field | Value |
| --- | --- |
| **Document** | Architecture & product overview |
| **Version** | 0.2.0 (trimmed from full SE draft) |
| **Updated** | 2026-08-10 |
| **Related** | [`PHASE0_DECISIONS.md`](./PHASE0_DECISIONS.md) — locked auth rules |
| **Archive** | [`PHASE1_SOFTWARE_ENGINEERING.full.md`](./PHASE1_SOFTWARE_ENGINEERING.full.md) — long original |

---

## 1. Executive summary

**Pouya Cloud** is a **hybrid intelligent marketplace**:

- Sell **owned** catalog products.
- Discover and surface **external** offers (Digikala, Divar, Technolife, …) when useful.
- Support **natural-language** search (Persian / English) via NLP + vector similarity.
- Personalize the home feed from a **first-party** digital behavior profile.
- Track guests with cookies; require login mainly at checkout / custom order / alert activation.
- Rank results as: **owned in-stock → owned OOS → external**.

This document describes vision, architecture, main subsystems, and delivery direction — without the full formal SE appendices of the long draft.

---

## 2. Problem & goals

### Problem

Shoppers jump between stores, fight rigid keyword filters, miss price drops, and get weak recommendations.

### Goals

| Goal | Meaning |
| --- | --- |
| Unify discovery | One search over owned + external |
| Semantic search | NL queries, not only exact keywords |
| Own stock first | Prefer what we can fulfill |
| Progressive auth | Browse as guest; OTP when needed |
| Personalize | Feed from on-site searches, views, cart |

### Scope

**In:** owned catalog, semantic search, crawl/ingest of external offers, guest→user merge, personalized feed, alerts, custom orders, admin.

**Out (for now):** third-party sellers on our platform, native apps, paying on Digikala for the user, full legal compliance package as an implemented workstream.

---

## 3. System overview & microservices

MVP ships as a **modular monolith** (Express modules) with clear boundaries so pieces can split into services later. Target topology:

```text
                    ┌─────────────┐     ┌──────────────┐
  Browser / Admin ─►│ API / BFF   │────►│ Auth (OTP)   │
                    └──────┬──────┘     └──────────────┘
                           │
        ┌──────────────────┼──────────────────┐
        ▼                  ▼                  ▼
  Catalog Service    Search / Embed     Profile / Recs
  Order Service      Alert / Notif      Crawl / Ingest
        │                  │                  │
        ▼                  ▼                  ▼
   Owned Product DB   Vector DB (Qdrant)  External Offer DB
   (+ users, orders)                      (+ crawl jobs)
```

| Module / future service | Responsibility |
| --- | --- |
| **Frontend (Next.js)** | Storefront, search UI, home, checkout, RTL |
| **API / BFF** | HTTP edge, cookies, rate limits |
| **Auth** | OTP, sessions, guest merge |
| **Catalog** | Owned SKUs, stock, price, media |
| **Search / Embedding** | Intent, ANN retrieval, ranking |
| **Crawl / Ingest** | External sources → normalized offers |
| **Profile / Recommendations** | Events, home sections |
| **Alerts / Notifications** | Criteria match → Email / SMS |
| **Orders** | Checkout + custom requests |
| **Admin** | Catalog CRUD, crawl ops, order status |

**Current implementation note:** API + modules run in one Node process; product DB is Prisma/SQLite (Postgres-ready); vectors use **Qdrant** (optional) with SQLite JSON fallback. Crawl workers and a dedicated external-offer store are the next scale-out step.

---

## 4. Frontend (Next.js)

| Concern | Approach |
| --- | --- |
| Framework | Next.js App Router, RTL-ready UI |
| Key routes | `/`, `/shop`, `/product/[slug]`, `/auth`, `/orders`, `/cart`, `/checkout/[id]`, `/staff/login`, `/staff/...` |
| Auth UX | OTP screens; guest browsing until gated actions |
| Search | Keyword + smart (NL) search against API |
| Home | Sends recent signals (searches, views, cart, categories) → personalized sections |
| Cart | Client cart; checkout requires auth |
| API access | Same-origin `/api` proxy to Express backend |

Frontend stays thin: presentation + light client state; business rules and ranking live on the backend.

---

## 5. Backend

| Concern | Approach |
| --- | --- |
| Runtime | Node.js, Express 5, ESM |
| Structure | Route modules (`auth`, `catalog`, `home`, `orders`, `admin`) + services |
| Validation | Zod on inputs |
| ORM | Prisma |
| Security | HttpOnly cookies, OTP rate limits, admin JWT separate from user JWT |
| Jobs (planned) | Queue workers for crawl, re-embed, alert evaluation |

### Important APIs (summary)

| Area | Examples |
| --- | --- |
| Auth | `POST /api/auth/otp/request`, `otp/verify`, `register`, `login`, `logout` |
| Catalog | browse, `smart-search`, product by id/slug |
| Home | `POST /api/home` with behavior signals |
| Orders | create / list / cancel (auth) |
| Admin | product CRUD, reindex, vector sync, order status |

---

## 6. OTP & authentication

**Principle:** progressive engagement — browse freely; authenticate when value requires identity.

| Action | Auth? |
| --- | --- |
| Browse / search / PDP | No (`pc_sid` guest cookie) |
| Basic personalized home | No (cookie-backed profile) |
| Draft alert | Soft gate |
| Activate SMS/Email alert | Yes |
| Place order / custom order | Yes |
| Account / order history | Yes |

### Locked decisions (see Phase 0 doc)

- Identity: **exactly one** of email **or** phone at signup time.
- Method: **OTP only** (no password in early phases).
- Guest cookie: `pc_sid` (HttpOnly, SameSite=Lax, ~180d).
- Session: `pc_token` JWT (HttpOnly, ~30d).
- On verify: merge guest profile + events (+ draft alerts) → user; rotate `pc_sid`.
- Phone OTP: Melipayamak; email OTP: stub until provider chosen.
- OTP safety: TTL, max verify attempts, cooldown, rate limit.

---

## 7. Database — our products (owned catalog)

Primary store for first-party commerce and identity.

| Entity | Role |
| --- | --- |
| `Product` | Title, description, brand, category, price, stock, images, source=`owned`, embedding fields |
| `User` | Account after OTP |
| `DigitalProfile` / `BehaviorEvent` | Guest & user on-site behavior |
| `Order` / line items | Checkout |
| `Alert` | Watch criteria (draft → active) |
| `Admin` / `AuthSession` | Ops login & session revoke |

### Owned product fields (conceptual)

```text
id, slug, title, description, brand, category
price, currency, inStock, imageUrl
source = owned
embedding, embeddingModel, embeddingText   # for search
```

**Today:** SQLite via Prisma. **Target:** PostgreSQL without redesigning models.

**Ranking rule for owned vs external:** always show both when matched; boost **owned + in stock**.

---

## 8. Database — outer products (external offers)

Separate logical store (can be same Postgres cluster, different tables/schema) for crawled marketplace offers. Must not be confused with owned inventory.

| Entity | Role |
| --- | --- |
| `ExternalOffer` | Source, URL, title, price, currency, availability snapshot, raw attrs |
| `CrawlSource` | Digikala / Divar / Technolife config, schedule, health |
| `CrawlJob` / run log | Success rate, freshness, errors |
| `OfferChange` | Price delta / stock change events for alerts |

### External offer fields (conceptual)

```text
id, source, externalUrl, title, brand?, category?
price, currency, lastSeenAt, checksum
normalizedAttrs (JSON)
matchedOwnedProductId?   # optional link to our SKU
embedding ref → Vector DB
```

**Rules**

- Store **attribution** + **last-seen timestamp** (prices go stale).
- Click-out to source site — we do **not** checkout on their behalf.
- Dedupe by URL hash, GTIN/SKU if any, or fuzzy title+brand.
- Embed external docs into the **same vector index** (with `source` payload) so search is unified.

---

## 9. Crawl engine

### Goals

Keep a fresh secondary index of external offers; normalize heterogeneous HTML/API payloads; feed search, PDP fallback, and alerts.

### Pipeline

1. **Schedule** — per-source cron / queue.
2. **Fetch** — rate-limited HTTP; robots awareness; prefer official APIs/affiliates.
3. **Parse** — source adapters (`DigikalaAdapter`, `DivarAdapter`, …).
4. **Normalize** — map to `ExternalOffer` + canonical categories/attrs.
5. **Dedupe & upsert** — detect price/stock changes.
6. **Emit events** — re-embed + alert evaluation.
7. **Monitor** — freshness lag, block/ban signals, success rate.

### Adapter interface

```text
CrawlSourceAdapter
  fetchListing(query | category) -> raw[]
  fetchProduct(url) -> raw
  parse(raw) -> NormalizedOffer
```

### Legal / ops constraints

Prefer APIs over scraping; respect ToS/robots; polite rates; no personal data from sources; show price as “last seen”.

---

## 10. Semantic search & vector store

### Pipeline

1. Parse intent (category, brand, budget, keywords) — rules + optional LLM.
2. Embed query (local multilingual E5 today).
3. ANN retrieve from vector DB (owned + external docs).
4. Apply hard filters (price, category, …).
5. Re-rank: owned in-stock boost, profile affinity, keyword soft boost.
6. Return ranked list + short Persian explanation.

### Why a vector DB

Semantic match beyond keywords; shared index for owned + outer products; similar-item / OOS fallback via neighbors.

| Mode | Behavior |
| --- | --- |
| `VECTOR_STORE=qdrant` | HNSW ANN (Docker Compose) |
| `VECTOR_STORE=sqlite` | Cosine over JSON embeddings (dev / fallback) |

Product **rows** stay in relational DBs; **vectors** live in Qdrant (or JSON fallback).

---

## 11. Recommendations & digital profile

**First-party only** — searches, views, cart, category filters on *our* site (not the user’s Digikala history).

| Signal | Use |
| --- | --- |
| Searches | Per-query and round-robin personal sections |
| Product views | “Continue browsing” / similar |
| Cart adds | Strong purchase intent |
| Categories | Shop filter affinity |

Home API accepts a structured `signals` payload and returns ranked sections. Guest events merge onto the user at OTP verify.

---

## 12. Alerts (brief)

Users define criteria (e.g. laptop ≤ 40M, brand set, weight). Matching triggers: new crawl upsert, owned restock, price drop. Channels: Email / SMS after auth activation; cooldown & digest to avoid spam.

---

## 13. Technology stack

| Layer | Choice |
| --- | --- |
| Frontend | Next.js |
| Backend | Node.js + Express (modular monolith → services) |
| Owned + users DB | Prisma → SQLite now, PostgreSQL later |
| External offers DB | PostgreSQL tables (planned; same cluster OK) |
| Vector | Qdrant (pgvector alternative if all-in on Postgres) |
| Queue / cache | Redis + BullMQ / RabbitMQ (planned for crawl workers) |
| Embeddings | Local `multilingual-e5-small` (cloud optional) |
| SMS OTP | Melipayamak |
| Infra | Docker Compose (Qdrant today; workers later) |

---

## 14. Delivery roadmap (indicative)

| Phase | Focus | Exit idea |
| --- | --- | --- |
| 0 | Foundations, auth decisions | Repo + OTP guest path |
| 1 | Owned storefront MVP | Buy owned in-stock E2E |
| 2 | Semantic search | Golden NL queries relevant |
| 3 | Crawl + external DB | OOS shows external alts |
| 4 | Profile, feed, alerts | Alert fires on new offer |
| 5 | Custom orders + harden | Ops resolves custom request |

**Done / in progress in codebase:** OTP + guest merge, owned catalog, smart search + Qdrant, personalized home, orders, admin. **Next major gap:** crawl engine + external offer DB adapters.

---

## 15. Stakeholders & personas

| Stakeholder | Interest |
| --- | --- |
| Product owner | Vision, prioritization |
| Engineering | Architecture, delivery |
| Catalog / ops | Inventory, crawl health |
| End customers | Fast find, trust |
| Legal | ToS, privacy, SMS consent |

**Personas:** price-sensitive student; convenience shopper; spec hunter; admin operator.

---

## 16. Functional requirements (condensed)

- **Catalog:** owned CRUD, PDP, OOS → external alternatives.
- **External discovery:** ingest offers; always show owned + external with labels; click-out only.
- **Search:** NL intent + vector retrieval + hard filters + owned-in-stock boost.
- **Personalization:** first-party events; cookie guest profile; merge on login.
- **Alerts / orders / admin:** criteria + Email/SMS; auth at checkout; admin crawl + catalog.

---

## 17. Non-functional requirements

| ID | Category | Requirement |
| --- | --- | --- |
| NFR-01 | Performance | Search P95 < 1.5s |
| NFR-02 | Scalability | Scale API, crawl, embed workers |
| NFR-03 | Availability | ~99.5% storefront (MVP) |
| NFR-05 | Security | Secrets, tokens, PII |
| NFR-06 | Privacy | Consent; export/delete |
| NFR-08 | i18n | Persian-first, RTL |
| NFR-09 | Compliance | robots/ToS/rate limits |

---

## 18. Use cases & domain rules

**MVP priorities:** browse, semantic search, PDP fallback, deferred auth + checkout, crawl ingestion (P0); feed, alerts, custom orders (P1).

**Domain rules:** owned `Product` is sellable; `ExternalOffer` is discovery but always eligible; boost owned in-stock without hiding externals; first-party `DigitalProfile`; versioned embeddings.

---

## 19. Sequence flows & microservice events

**Search:** intent → embed → ANN → hydrate owned/external DB → re-rank.  
**OTP merge:** guest `pc_sid` events → verify → user + rotate cookie.  
**Crawl:** schedule → fetch/parse → upsert offer → embed + alert match → notify.

**Target events:** `product.updated`, `offer.upserted`, `order.placed`, `alert.matched`, `user.merged`.  
Extract first: crawl workers, then search/embed, then notifications.

---

## 20. Risks

| Risk | Mitigation |
| --- | --- |
| Crawl blocked / ToS | Prefer APIs; legal review; polite rates |
| Stale external prices | “Last seen”; hot-SKU refresh |
| Weak Persian retrieval | Golden queries; model bake-off |
| Monolith growth | Module boundaries; extract crawl/search first |
| Guest merge edge cases | Idempotent merge; rotation tests |

---

## 21. Where to look in the repo

| Path | What |
| --- | --- |
| `frontend/` | Next.js UI |
| `backend/src/routes/` | HTTP APIs |
| `backend/src/services/ragSearch.js` | Smart search |
| `backend/src/services/vectorStore.js` | Qdrant / SQLite vectors |
| `backend/src/services/recommendations.js` | Home feed |
| `docker-compose.yml` | Qdrant |
| `docs/architecture/PHASE0_DECISIONS.md` | Locked OTP / cookies |

Root `README.md` has run instructions.
