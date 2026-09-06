# Phase 1 — Software Engineering Document  
## Intelligent Hybrid Marketplace Platform

| Field | Value |
| --- | --- |
| **Document type** | Vision, Scope & Requirements (Phase 1) |
| **Status** | Draft — post kickoff meeting |
| **Version** | 0.1.0 |
| **Language** | English |
| **Last updated** | 2026-08-01 |

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Vision & Product Goals](#2-vision--product-goals)
3. [Problem Statement](#3-problem-statement)
4. [Scope](#4-scope)
5. [Stakeholders & Personas](#5-stakeholders--personas)
6. [System Overview](#6-system-overview)
7. [Functional Requirements](#7-functional-requirements)
8. [Non-Functional Requirements](#8-non-functional-requirements)
9. [Use Cases](#9-use-cases)
10. [Domain Model & Class Diagram](#10-domain-model--class-diagram)
11. [Sequence Diagrams](#11-sequence-diagrams)
12. [Architecture](#12-architecture)
13. [Data Architecture](#13-data-architecture)
14. [Crawl Engine](#14-crawl-engine)
15. [Semantic Search (NLP / LLM + Vector DB)](#15-semantic-search-nlp--llm--vector-db)
16. [Recommendation & Digital Profile](#16-recommendation--digital-profile)
17. [Alerts & Criteria Engine](#17-alerts--criteria-engine)
18. [Authentication Strategy](#18-authentication-strategy)
19. [Suggested Technology Stack](#19-suggested-technology-stack)
20. [Delivery Roadmap](#20-delivery-roadmap)
21. [Risks, Constraints & Open Questions](#21-risks-constraints--open-questions)
22. [Glossary](#22-glossary)
23. [Next Steps (Phase 2 Entry Criteria)](#23-next-steps-phase-2-entry-criteria)

---

## 1. Executive Summary

We are building a **hybrid intelligent marketplace**: a first-party storefront combined with cross-marketplace discovery, natural-language product search, personalized recommendations, price/availability alerts, and custom order requests.

**Core value proposition**

- Sell our own catalog products.
- Enrich discovery by crawling / aggregating offers from external marketplaces (e.g. Digikala, Divar, Technolife, and similar).
- If an item is unavailable in our inventory, surface equivalent external offers.
- Let users search in natural language (Persian / English) via NLP + vector similarity.
- Build a **first-party** digital behavior profile (on our site only) to power feed recommendations.
- Track guest behavior with **cookies** until login / sign-up.
- Allow deferred login until checkout / order submission.
- Let users define criteria (price, specs, etc.) and receive Email / SMS notifications when matches appear.
- Always show **owned + external** matches; rank **owned in-stock** higher when available.

This document captures **Phase 1 of the software engineering lifecycle**: vision, requirements, use cases, domain model, high-level architecture, and an implementation roadmap.

---

## 2. Vision & Product Goals

### 2.1 Vision statement

> Become the go-to shopping assistant where users find the right product — whether we sell it, or another trusted marketplace does — through conversational search, personalized feeds, and proactive alerts.

### 2.2 Primary goals

- **Unify discovery**: one search surface over owned + external inventories.
- **Reduce decision friction**: semantic search instead of rigid filters only.
- **Personalize continuously**: recommendations from browsing, searches, and purchases.
- **Convert opportunistically**: guest browsing → auth only when needed (checkout / custom order / alert management).
- **Monetize owned inventory first**, while still being useful when we cannot fulfill.

### 2.3 Success metrics (initial KPIs)

| KPI | Description | Target (MVP hypothesis) |
| --- | --- | --- |
| Search success rate | Share of searches that lead to product click | ≥ 60% |
| Own-inventory conversion | Orders from owned SKUs / sessions with owned matches | Track baseline |
| External click-out rate | Users who click external offers when own stock is missing | Track baseline |
| Alert engagement | Alerts created → notified → clicked | ≥ 25% click-through |
| Feed CTR | Clicks on recommended feed items | ≥ 8% |
| Time-to-first-result (P95) | Semantic + catalog search latency | < 1.5s |

---

## 3. Problem Statement

Traditional e-commerce sites only show their own stock. Users often:

- Search across Digikala, Divar, Technolife, etc. manually.
- Struggle with keyword filters when intent is fuzzy (“light student laptop under 40M”).
- Miss restocks / price drops unless they check repeatedly.
- Receive generic recommendations unrelated to real intent.

Our platform addresses **fragmented discovery**, **weak semantic matching**, and **lack of proactive personalization**.

---

## 4. Scope

### 4.1 In scope (Phase 1 → MVP+)

- Product catalog for **owned inventory** (CRUD, stock, price, media).
- Product discovery: browse, filter, **semantic NL search**.
- Cross-marketplace aggregation via **crawl / scrape / partner feeds** (legal & technical approach TBD).
- Fallback suggestions from external sources when owned stock is unavailable.
- Guest browsing; deferred authentication at order / custom order / saved alerts.
- Personalized feed based on digital behavior profile.
- User-defined **watch criteria** + Email / SMS notifications.
- Custom / personalized order requests (“I want X with these constraints”).
- Admin tools for catalog, crawl jobs, and basic analytics.

### 4.2 Out of scope (for now)

- Full multi-vendor marketplace (third parties selling *on* our platform as sellers).
- Native mobile apps (responsive web first).
- Real-time chat commerce / live agent.
- Payment orchestration for external marketplaces (we deep-link / redirect; we do not checkout on Digikala for the user).
- Full legal compliance package (must be designed early, but implementation is a later workstream).
- Advanced fraud / KYC systems beyond basic auth.

### 4.3 Assumptions

- External sites may not provide official APIs; crawl frequency and legality must be validated.
- Persian-language NLP is a first-class requirement for search intent parsing.
- Users may remain anonymous for a significant portion of the funnel.
- Owned inventory remains the preferred fulfillment path when available.

---

## 5. Stakeholders & Personas

### 5.1 Stakeholders

| Stakeholder | Interest |
| --- | --- |
| Product owner | Vision, prioritization, business model |
| Engineering team | Architecture, delivery, quality |
| Operations / catalog | Inventory accuracy, pricing |
| Marketing | Acquisition, campaigns, alerts copy |
| End customers | Find products fast, fair prices, trust |
| Legal / compliance | Scraping ToS, privacy, SMS consent |
| External marketplaces | Indirect — data source / competition |

### 5.2 Personas

**P1 — Price-sensitive student**  
Wants a “light student laptop under 40 million”; compares many stores; reacts to alerts.

**P2 — Convenience shopper**  
Prefers buying from us if in stock; otherwise accepts a trusted external link.

**P3 — Spec hunter**  
Defines precise criteria (RAM, weight, brand) and waits for matches.

**P4 — Admin operator**  
Manages catalog, monitors crawl health, reviews custom orders.

---

## 6. System Overview

```mermaid
flowchart TB
  subgraph Clients
    WEB[Web App]
    ADMIN[Admin Panel]
  end

  subgraph Edge
    API[API Gateway / BFF]
    AUTH[Auth Service]
  end

  subgraph Core Services
    CAT[Catalog Service]
    SEARCH[Search & Embedding Service]
    CRAWL[Crawl / Ingest Engine]
    REC[Recommendation Service]
    PROFILE[Digital Profile Service]
    ALERT[Criteria & Alert Service]
    ORDER[Order & Custom Request Service]
    NOTIF[Notification Service]
  end

  subgraph Data
    PG[(Relational DB)]
    VDB[(Vector DB)]
    CACHE[(Cache / Redis)]
    MQ[(Message Queue)]
    OBJ[(Object Storage)]
  end

  WEB --> API
  ADMIN --> API
  API --> AUTH
  API --> CAT
  API --> SEARCH
  API --> REC
  API --> PROFILE
  API --> ALERT
  API --> ORDER
  API --> NOTIF

  CRAWL --> MQ
  MQ --> CAT
  MQ --> SEARCH
  SEARCH --> VDB
  CAT --> PG
  PROFILE --> PG
  REC --> PROFILE
  ALERT --> NOTIF
  ORDER --> PG
  CAT --> OBJ
  API --> CACHE
```

**Product experience in one sentence**  
User searches or browses → results always include **owned + external** offers, with **owned in-stock ranked first** → personalizes feed & alerts from a **first-party digital profile** (cookie-backed while guest).

---

## 7. Functional Requirements

### 7.1 Catalog & storefront

- **FR-CAT-01**: System shall maintain an owned product catalog (title, description, brand, category, attributes, price, stock, images).
- **FR-CAT-02**: System shall support product availability states: `in_stock`, `out_of_stock`, `preorder`, `discontinued`.
- **FR-CAT-03**: Storefront shall display product detail pages with specs and related items.
- **FR-CAT-04**: When owned product is unavailable, system shall show alternative external offers for the same / similar product.

### 7.2 Cross-marketplace discovery

- **FR-EXT-01**: System shall ingest product offers from configured external sources (Digikala, Divar, Technolife, …).
- **FR-EXT-02**: Each external offer shall store source, URL, price, currency, title, snapshot time, and normalized attributes when possible.
- **FR-EXT-03**: Search, feed, and PDP results shall **always include both** owned products and external offers (when matches exist), with clear source labeling.
- **FR-EXT-04**: Clicking an external offer shall open / deep-link to the source site (no fake checkout).

### 7.3 Semantic search

- **FR-SRCH-01**: Users shall search with natural language queries (e.g. “لپتاپ دانشجویی سبک زیر ۴۰ میلیون”).
- **FR-SRCH-02**: System shall parse constraints (category, budget, weight, audience, brand, …) via NLP / LLM.
- **FR-SRCH-03**: System shall retrieve candidates from a **vector database** using embeddings of product text + attributes.
- **FR-SRCH-04**: System shall apply hard filters (price ≤ X) after / during retrieval (hybrid search).
- **FR-SRCH-05**: Ranking rule — always surface owned + external matches together; **owned in-stock items rank above** owned OOS and external offers. If owned stock is unavailable, external (and owned OOS) alternatives remain visible.

### 7.4 Personalization & feed

- **FR-REC-01**: System shall record **first-party** digital behavior events on our platform only (views, searches, clicks, dwell, add-to-cart, purchases, alert creates). Do **not** ingest off-site behavior from Google, Meta, or other third-party ad/analytics graphs.
- **FR-REC-02**: For guests (not logged in), identify and persist behavior via a **cookie-backed session**; maintain a **digital profile** per cookie session and per registered user.
- **FR-REC-03**: On login / sign-up, merge cookie-session profile, cart, and draft alerts into the authenticated user profile.
- **FR-REC-04**: User home / feed shall show personalized recommendations (owned in-stock boosted when available; externals still included).
- **FR-REC-05**: Cold-start users shall receive popular / trending / editorial fallbacks.

### 7.5 Criteria & notifications

- **FR-ALT-01**: Users shall define watch criteria (e.g. category, max price, keywords, brands, min rating).
- **FR-ALT-02**: When a matching owned or external offer appears / price drops, system shall notify via Email and/or SMS.
- **FR-ALT-03**: Users shall manage (pause / edit / delete) alerts after authentication.
- **FR-ALT-04**: System shall respect notification consent and frequency caps.

### 7.6 Orders & custom requests

- **FR-ORD-01**: Users may browse as guests; authentication is required at order placement.
- **FR-ORD-02**: Users can place orders for owned in-stock products (standard checkout).
- **FR-ORD-03**: Users can submit **personalized / custom orders** describing desired product constraints when no exact match exists.
- **FR-ORD-04**: Ops / admin can review custom requests and respond with proposals (owned or external).

### 7.7 Auth & account

- **FR-AUTH-01**: Sign-up / login may be deferred until checkout, custom order, or alert persistence.
- **FR-AUTH-02**: Before auth, guest identity and behavior are managed with a **first-party cookie** (session id) tied to the digital profile.
- **FR-AUTH-03**: On login / sign-up, merge cookie-session profile, cart, and alert drafts into the user account; rotate/bind the cookie to the authenticated user.
- **FR-AUTH-04**: Support phone OTP and/or email+password (exact methods TBD).

### 7.8 Admin

- **FR-ADM-01**: Manage catalog, prices, stock, media.
- **FR-ADM-02**: Configure crawl sources, schedules, and inspect job health.
- **FR-ADM-03**: Review custom orders and alert volumes.
- **FR-ADM-04**: Basic dashboards: search terms, conversion, crawl freshness.

---

## 8. Non-Functional Requirements

| ID | Category | Requirement |
| --- | --- | --- |
| NFR-01 | Performance | Search P95 < 1.5s for typical queries |
| NFR-02 | Scalability | Support horizontal scale of API, crawl workers, embedding workers |
| NFR-03 | Availability | Storefront target 99.5% monthly (MVP) |
| NFR-04 | Consistency | Catalog price/stock eventually consistent with crawl snapshots ≤ configured SLA |
| NFR-05 | Security | Encrypt secrets; secure auth tokens; protect PII |
| NFR-06 | Privacy | GDPR-like consent for tracking & SMS; deletable profiles |
| NFR-07 | Observability | Structured logs, metrics, tracing for search / crawl / notifications |
| NFR-08 | i18n | Persian-first UI; RTL; optional English |
| NFR-09 | Compliance | Respect robots.txt / ToS / rate limits for external sources |
| NFR-10 | Maintainability | Clear service boundaries; documented APIs |

---

## 9. Use Cases

### 9.1 Use case diagram

```mermaid
flowchart LR
  Guest((Guest User))
  User((Registered User))
  Admin((Admin))
  Ext[[External Marketplaces]]
  Notif[[Email / SMS Gateway]]

  Guest -->|UC01 Browse catalog| SYS[Platform]
  Guest -->|UC02 Semantic search| SYS
  Guest -->|UC03 View product + fallbacks| SYS
  Guest -->|UC04 Build digital profile events| SYS
  Guest -->|UC05 Create alert draft| SYS
  Guest -->|UC06 Start checkout → login| SYS
  Guest -->|UC07 Submit custom order → login| SYS

  User -->|UC08 Complete order| SYS
  User -->|UC09 Manage alerts| SYS
  User -->|UC10 View personalized feed| SYS
  User -->|UC11 Update preferences| SYS

  Admin -->|UC12 Manage catalog| SYS
  Admin -->|UC13 Configure crawl jobs| SYS
  Admin -->|UC14 Review custom orders| SYS

  SYS -->|Ingest offers| Ext
  SYS -->|Send notifications| Notif
```

### 9.2 Priority use cases (MVP)

| ID | Use case | Priority | Actor |
| --- | --- | --- | --- |
| UC02 | Semantic product search | P0 | Guest / User |
| UC03 | PDP with external fallback | P0 | Guest / User |
| UC01 | Browse owned catalog | P0 | Guest / User |
| UC06/08 | Deferred auth + checkout | P0 | Guest → User |
| UC04/10 | Behavior tracking + feed | P1 | Guest / User |
| UC05/09 | Criteria alerts | P1 | Guest → User |
| UC07 | Custom order request | P1 | Guest → User |
| UC13 | Crawl ingestion | P0 (backend) | System / Admin |

### 9.3 Sample use case narrative — UC02 Semantic search

- **Actor**: Guest
- **Precondition**: Search service and vector index are healthy
- **Main flow**:
  1. User enters NL query.
  2. System extracts structured constraints (budget, category, attributes).
  3. System embeds query and retrieves nearest products from vector DB.
  4. System applies hard filters and business ranking (owned-in-stock first).
  5. System returns ranked list with source badges.
- **Alternate**: Low-confidence parse → ask clarifying chips / show broad results.
- **Postcondition**: Search event stored in digital profile / session.

---

## 10. Domain Model & Class Diagram

```mermaid
classDiagram
  class User {
    +UUID id
    +String phone
    +String email
    +DateTime createdAt
  }

  class AnonymousSession {
    +UUID sessionId
    +DateTime lastSeenAt
  }

  class DigitalProfile {
    +UUID id
    +JSON preferences
    +JSON affinityScores
    +merge(sessionOrUser)
  }

  class BehaviorEvent {
    +UUID id
    +String type
    +JSON payload
    +DateTime occurredAt
  }

  class Product {
    +UUID id
    +String sku
    +String title
    +Money price
    +StockStatus status
    +JSON attributes
  }

  class ExternalOffer {
    +UUID id
    +String source
    +String url
    +Money price
    +DateTime snapshotAt
    +JSON raw
  }

  class ProductEmbedding {
    +UUID productOrOfferId
    +Vector vector
    +String modelVersion
  }

  class SearchQuery {
    +String rawText
    +JSON parsedConstraints
  }

  class WatchCriteria {
    +UUID id
    +JSON rules
    +Boolean active
    +NotifyChannel[] channels
  }

  class AlertNotification {
    +UUID id
    +String channel
    +String status
    +DateTime sentAt
  }

  class Order {
    +UUID id
    +OrderStatus status
    +Money total
  }

  class CustomOrderRequest {
    +UUID id
    +String description
    +JSON constraints
    +RequestStatus status
  }

  User "1" --> "0..1" DigitalProfile
  AnonymousSession "1" --> "0..1" DigitalProfile
  DigitalProfile "1" --> "*" BehaviorEvent
  Product "1" --> "0..1" ProductEmbedding
  ExternalOffer "1" --> "0..1" ProductEmbedding
  Product "0..*" --> "0..*" ExternalOffer : similar / matched
  User "1" --> "*" WatchCriteria
  WatchCriteria "1" --> "*" AlertNotification
  User "1" --> "*" Order
  Order "1" --> "*" Product
  User "1" --> "*" CustomOrderRequest
  SearchQuery ..> ProductEmbedding : retrieves via
```

### 10.1 Key domain rules

- Owned `Product` is the canonical sellable entity.
- `ExternalOffer` is discovery / fallback only, but is **always eligible** to appear alongside owned results.
- Ranking boosts **owned in-stock** above owned OOS and externals; it does not hide externals when owned matches exist.
- `DigitalProfile` is **first-party only** (behavior on our site). Guests are keyed by a **cookie session id**; profile merges on auth.
- `WatchCriteria` evaluation runs against both owned products and external offers.
- Embeddings must be versioned (`modelVersion`) to allow re-indexing.

---

## 11. Sequence Diagrams

### 11.1 Semantic search

```mermaid
sequenceDiagram
  actor U as User
  participant WEB as Web App
  participant API as API / BFF
  participant NLP as Intent Parser NLP/LLM
  participant SRCH as Search Service
  participant VDB as Vector DB
  participant CAT as Catalog DB
  participant PROF as Profile Service

  U->>WEB: Enter NL query
  WEB->>API: POST /search {query, sessionId}
  API->>NLP: Parse constraints
  NLP-->>API: {category, maxPrice, attrs...}
  API->>SRCH: Hybrid search(request)
  SRCH->>VDB: Similarity query(embedding)
  VDB-->>SRCH: Candidate IDs + scores
  SRCH->>CAT: Fetch products/offers + stock
  SRCH-->>API: Ranked results (owned first)
  API->>PROF: Record SearchEvent
  API-->>WEB: Results payload
  WEB-->>U: Render list + filters
```

### 11.2 Unavailable owned product → external fallback

```mermaid
sequenceDiagram
  actor U as User
  participant WEB as Web App
  participant API as API
  participant CAT as Catalog
  participant MATCH as Similarity Matcher
  participant EXT as External Offers Store

  U->>WEB: Open product page
  WEB->>API: GET /products/{id}
  API->>CAT: Load product
  alt in_stock
    API-->>WEB: Product + buy CTA
  else out_of_stock / missing
    API->>MATCH: Find similar owned + external
    MATCH->>EXT: Query by embedding / SKU map
    EXT-->>MATCH: Offers
    MATCH-->>API: Alternatives ranked
    API-->>WEB: Product (OOS) + external suggestions
  end
```

### 11.3 Deferred auth at checkout

```mermaid
sequenceDiagram
  actor G as Guest
  participant WEB as Web
  participant API as API
  participant AUTH as Auth
  participant ORD as Order Service
  participant PROF as Profile

  G->>WEB: Add to cart / checkout
  WEB->>API: Create order intent (session)
  API-->>WEB: Auth required
  WEB->>G: Login / Sign-up
  G->>AUTH: OTP / credentials
  AUTH-->>WEB: Token + userId
  WEB->>API: Confirm order + token
  API->>PROF: Merge session profile → user
  API->>ORD: Place order
  ORD-->>API: Order created
  API-->>WEB: Success
```

### 11.4 Criteria alert lifecycle

```mermaid
sequenceDiagram
  actor U as User
  participant WEB as Web
  participant ALT as Alert Service
  participant CRAWL as Crawl / Catalog updates
  participant ENG as Criteria Engine
  participant N as Notification Service

  U->>WEB: Define criteria (price, specs)
  WEB->>ALT: Save WatchCriteria
  CRAWL-->>ENG: New/updated offer event
  ENG->>ENG: Evaluate matching criteria
  alt match found
    ENG->>N: Enqueue Email/SMS
    N-->>U: Notification
    U->>WEB: Open deep link / search results
  end
```

### 11.5 Crawl → index pipeline

```mermaid
sequenceDiagram
  participant SCH as Scheduler
  participant WRK as Crawl Worker
  participant SRC as External Site
  participant NORM as Normalizer
  participant Q as Queue
  participant EMB as Embedding Worker
  participant VDB as Vector DB
  participant DB as Offer Store

  SCH->>WRK: Start job (source, limits)
  WRK->>SRC: Fetch pages / APIs
  SRC-->>WRK: Raw HTML/JSON
  WRK->>NORM: Parse title, price, url, attrs
  NORM->>DB: Upsert ExternalOffer
  NORM->>Q: Publish OfferUpserted
  Q->>EMB: Consume
  EMB->>EMB: Build text → embedding
  EMB->>VDB: Upsert vector
```

---

## 12. Architecture

### 12.1 Architectural style

- **Modular monolith first** (recommended for MVP), with clear module boundaries that can split into services later:
  - Catalog
  - Search / Embeddings
  - Crawl / Ingest
  - Profile / Recommendations
  - Alerts / Notifications
  - Orders
  - Auth
- Event-driven integration via a message queue for crawl → embed → alert evaluation.
- BFF / API gateway for web clients.

### 12.2 Component responsibilities

| Component | Responsibility |
| --- | --- |
| Web App | Storefront, search UI, feed, checkout, RTL |
| Admin Panel | Catalog & crawl ops |
| Catalog module | Owned SKUs, stock, pricing |
| Crawl engine | Scheduled extraction, normalization, dedupe |
| Search module | Intent parse, hybrid retrieval, ranking |
| Vector DB | Semantic similarity index |
| Profile module | Event ingestion, preference vectors |
| Recommendation | Feed generation, similar items |
| Alert module | Criteria DSL + matching |
| Notification | Email / SMS providers |
| Order module | Checkout + custom requests |

### 12.3 High-level deployment view

```mermaid
flowchart LR
  CDN[CDN / Static] --> WEB[Web]
  WEB --> API[API]
  API --> APP[App Modules]
  APP --> PG[(Postgres)]
  APP --> VDB[(Qdrant / pgvector / Milvus)]
  APP --> REDIS[(Redis)]
  APP --> MQ[(RabbitMQ / NATS / Kafka)]
  WORKERS[Crawl + Embed + Alert Workers] --> MQ
  WORKERS --> PG
  WORKERS --> VDB
```

---

## 13. Data Architecture

### 13.1 Logical stores

| Store | Data |
| --- | --- |
| Relational DB | Users, orders, products, offers metadata, criteria, events (or events in OLAP later) |
| Vector DB | Embeddings for products & external offers (+ optionally queries) |
| Cache | Hot search results, session cart, rate limits |
| Object storage | Product images, crawl raw snapshots (optional) |
| Queue | Async jobs |

### 13.2 Product document for embedding (conceptual)

```text
title: ASUS Vivobook 15
brand: ASUS
category: laptop
audience: student
attributes: weight_kg=1.7, ram_gb=16, storage=512ssd
description: ...
price_irr: 380000000
source: owned | digikala | divar | technolife
availability: in_stock
```

### 13.3 Event schema (examples)

- `product_viewed`
- `search_performed`
- `result_clicked`
- `external_offer_clicked`
- `add_to_cart`
- `order_completed`
- `alert_created`
- `alert_notified_clicked`

---

## 14. Crawl Engine

### 14.1 Goals

- Keep a fresh secondary index of external offers.
- Normalize heterogeneous data into a common `ExternalOffer` model.
- Feed search, fallback, and alert matching.

### 14.2 Pipeline stages

1. **Schedule** — per-source cron / queue.
2. **Fetch** — HTTP with rate limits, proxies if needed, robots awareness.
3. **Parse** — source-specific adapters (DigikalaAdapter, DivarAdapter, …).
4. **Normalize** — map to canonical attributes / categories.
5. **Dedupe** — URL hash, GTIN/SKU if available, fuzzy title+brand.
6. **Persist** — upsert offer + change detection (price delta).
7. **Emit events** — for embedding refresh & alert engine.
8. **Monitor** — success rate, freshness lag, ban/block signals.

### 14.3 Legal / ethical constraints (must decide early)

- Prefer official APIs / affiliate feeds when available.
- If scraping: respect robots.txt, ToS, rate limits; store attribution; avoid personal data.
- Cache snapshots; do not overload target sites.
- Product decision: show price as “last seen” with timestamp.

### 14.4 Adapter pattern

```text
CrawlSource Adapter
  - fetchListing(query|category)
  - fetchProduct(url)
  - parse(raw) -> NormalizedOffer
```

---

## 15. Semantic Search (NLP / LLM + Vector DB)

### 15.1 Query understanding

Example query:  
“من یه لپتاپ دانشجویی سبک زیر ۴۰ میلیون میخوام”

Parsed constraints (illustrative):

| Field | Value |
| --- | --- |
| category | laptop |
| audience | student |
| attribute | weight = light (e.g. ≤ 1.8kg heuristic) |
| max_price | 40_000_000 IRR |
| language | fa |

### 15.2 Hybrid retrieval strategy

1. LLM / rules NLP → structured filters + rewritten search text.
2. Embed rewritten text → ANN search in vector DB (`top_k`).
3. Apply SQL/metadata filters (price, brand, category, stock).
4. Re-rank with business rules:
   - Always keep owned + external candidates in the result set
   - Boost owned + in stock above owned OOS and external offers
   - Price proximity to budget
   - Profile affinity boost (from on-site behavior)
5. Return results + optional “applied filters” chips for transparency.

> **Ranking clarification:** We do not show only our catalog. External offers are always part of discovery when they match. Owned in-stock products simply get higher rank / earlier placement.

### 15.3 Why vector DB

- Captures semantic similarity beyond exact keywords.
- Supports multi-field documents (title + specs + use-case phrases).
- Enables “similar product” and OOS fallback via nearest neighbors.

### 15.4 Model considerations

- Multilingual embedding model with strong Persian performance.
- Separate **intent LLM** (constraint extraction) from **embedding model** (retrieval).
- Cache embeddings; batch re-embed on model upgrade.

---

## 16. Recommendation & Digital Profile

### 16.1 Scope of “digital behavior”

**First-party only.** Digital behavior means interactions **inside our website** (and later our own apps): search, product views, clicks, dwell, cart, checkout, alerts, feed engagement.

It does **not** include the user’s activity on Google, Meta, Digikala, or other third-party platforms beyond the public offer data we crawl for catalog enrichment.

### 16.2 Guest tracking via cookies

- Before login / sign-up, assign a durable **first-party session cookie** (e.g. `pc_sid`).
- Attach all guest behavior events and draft cart/alerts to the cookie-backed digital profile.
- Respect consent / cookie policy where required; document retention for anonymous profiles.
- On authentication: merge cookie profile → user profile, then bind or rotate the cookie.

### 16.3 Digital profile contents

- Explicit preferences (brands, categories, budget range).
- Implicit affinities from weighted **on-site** events.
- Recent search intents on our platform.
- Demographic / context signals if provided (optional).

### 16.4 Recommendation surfaces

- Home feed
- “Similar items” on PDP
- “Because you searched …”
- Post-purchase accessories (later)

### 16.5 Algorithms (phased)

| Phase | Approach |
| --- | --- |
| MVP | Popularity + recent category affinity + similar embeddings; owned in-stock boost |
| v1 | Weighted on-site event scoring + collaborative filtering light |
| v2 | Learning-to-rank / bandits with online feedback |

### 16.6 Privacy

- First-party session cookie for anonymous profile.
- Clear consent for behavioral tracking where required.
- Merge & re-key on login; support delete/export later.

---

## 17. Alerts & Criteria Engine

### 17.1 Criteria examples

- Category = Laptop AND price ≤ 40M AND weight ≤ 1.8kg
- Brand ∈ {ASUS, Lenovo} AND RAM ≥ 16GB
- Exact product URL / SKU price drop ≥ 10%

### 17.2 Matching triggers

- New crawl upsert
- Owned stock back in
- Price change event

### 17.3 Notification channels

- Email
- SMS
- (Future: push)

### 17.4 Anti-spam rules

- Per-criteria cooldown
- Digest mode (daily) option
- Hard cap per user per day

---

## 18. Authentication Strategy

**Principle: progressive engagement**

| Action | Auth required? |
| --- | --- |
| Browse / search / view PDP | No (cookie session) |
| Personalized feed (basic) | No (cookie-backed profile) |
| Create alert (persist) | Soft gate — allow draft, require auth to activate SMS/Email |
| Checkout / place order | Yes |
| Custom order request | Yes |
| Manage account / order history | Yes |

Guests are tracked with a **first-party cookie**. On authentication: merge anonymous cart, on-site profile events, and draft alerts.

---

## 19. Suggested Technology Stack

> **Backend choice:** Node.js with **Express** (modular monolith) for MVP.  
> Other layers remain recommendations pending ADRs; capture final choices as Architecture Decision Records.

| Layer | Option A (pragmatic MVP) | Option B |
| --- | --- | --- |
| Frontend | Next.js (RTL, SSR) | Nuxt / Remix |
| Backend | Node.js (Express) modular monolith | NestJS (optional later) |
| DB | PostgreSQL | PostgreSQL |
| Vector | pgvector (start simple) | Qdrant / Milvus |
| Cache / queue | Redis + BullMQ / RabbitMQ | Redis + Kafka |
| NLP / LLM | Managed API for intent + open embedding model | Self-hosted LLM later |
| SMS / Email | Kavenegar / Ghasedak + SMTP provider | — |
| Infra | Docker Compose → K8s later | — |

---

## 20. Delivery Roadmap

### Phase 0 — Foundations (1–2 weeks)

- Finalize product name, positioning, and legal crawl stance.
- Repo setup, CI, coding standards, environments.
- Choose stack; create architecture decision records (ADRs).

### Phase 1 — Core storefront MVP

- Owned catalog + PDP + cart + checkout.
- Deferred auth.
- Basic admin catalog CRUD.
- **Exit criteria**: user can buy an in-stock owned product end-to-end.

### Phase 2 — Semantic search

- Embedding pipeline for owned products.
- NL query parsing (Persian).
- Hybrid search UI.
- **Exit criteria**: sample NL queries return relevant ranked results.

### Phase 3 — Crawl & external fallback

- 1–2 source adapters (start narrow).
- Offer store + freshness monitoring.
- OOS fallback on PDP + blended search results.
- **Exit criteria**: OOS product shows external alternatives with timestamps.

### Phase 4 — Profile, feed, alerts

- Event tracking + digital profile merge.
- Personalized feed v1.
- Watch criteria + Email (SMS second).
- **Exit criteria**: alert fires on matching newly ingested offer.

### Phase 5 — Custom orders & hardening

- Custom order workflow for ops.
- Observability, rate limits, re-embed jobs.
- Performance & security pass.
- **Exit criteria**: ops can resolve a custom request with proposal.

```mermaid
gantt
  title Suggested delivery timeline (indicative)
  dateFormat  YYYY-MM-DD
  section Foundations
  Phase 0 setup           :a0, 2026-08-01, 14d
  section MVP
  Phase 1 storefront      :a1, after a0, 28d
  section Intelligence
  Phase 2 semantic search :a2, after a1, 21d
  Phase 3 crawl fallback  :a3, after a2, 28d
  Phase 4 profile alerts  :a4, after a3, 28d
  Phase 5 custom orders   :a5, after a4, 21d
```

---

## 21. Risks, Constraints & Open Questions

### 21.1 Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Scraping blocked / illegal | High | Prefer APIs/affiliates; legal review; polite crawl |
| Poor Persian embeddings | High | Evaluate models early with golden query set |
| Stale external prices | Medium | Show “last seen”; refresh hot SKUs more often |
| Notification spam / cost | Medium | Caps, digests, consent |
| Scope creep (too many sources) | High | Start with 1–2 adapters |
| Cold start recommendations | Medium | Editorial + popularity fallbacks |

### 21.2 Open questions for next meeting

1. Official product / brand name?
2. Which external sources are P0 (exact list)?
3. Do we have affiliate / API partnerships, or crawl-only?
4. Payment provider for owned inventory?
5. SMS provider and OTP vs password?
6. Categories for MVP (only laptops/electronics, or broader)?
7. Who handles custom order fulfillment ops?
8. Budget for LLM API vs self-hosted models?
9. Data retention policy for behavior events?
10. Multi-language UI at launch or Persian-only?

---

## 22. Glossary

| Term | Meaning |
| --- | --- |
| Owned inventory | Products we sell and fulfill |
| External offer | Product listing scraped/ingested from another site |
| Digital profile | First-party model of on-site preferences/behavior (not Google/Meta graphs) |
| Cookie session | Guest identity via first-party cookie until login merge |
| Hybrid search | Vector similarity + metadata filters + business ranking |
| Watch criteria | User-defined rules that trigger notifications |
| Deferred auth | Allow usage before login; gate sensitive actions |
| Owned-first ranking | Always show owned + external; boost owned in-stock to the top |
| ANN | Approximate Nearest Neighbor search in vector space |

---

## 23. Next Steps (Phase 2 Entry Criteria)

Before detailed design / sprint planning, complete:

- [ ] Stakeholder sign-off on this Phase 1 document
- [ ] Answer open questions (Section 21.2)
- [ ] Produce ADR for crawl legality & stack choices
- [ ] Define MVP category scope + golden search queries (Persian)
- [ ] Wireframe key flows: Search, PDP fallback, Checkout auth, Alerts, Feed
- [ ] Create backlog epics aligned with roadmap phases
- [ ] Estimate Phase 1–2 engineering capacity

---

## Appendix A — Requirement Traceability (summary)

| Theme | Key FRs | Diagrams |
| --- | --- | --- |
| Storefront | FR-CAT-* | Class, UC01/03 |
| External discovery | FR-EXT-*, Crawl | Seq 11.2, 11.5 |
| Semantic search | FR-SRCH-* | Seq 11.1 |
| Personalization | FR-REC-* | Architecture, Class |
| Alerts | FR-ALT-* | Seq 11.4 |
| Orders | FR-ORD-*, Auth | Seq 11.3 |

---

## Appendix B — Meeting Notes Mapping

| Meeting point | Document section |
| --- | --- |
| Own products + sell | §7.1, §4 |
| Search other sites (Digikala, Divar, Technolife…) | §7.2, §14 |
| Need crawl engine | §14, Seq 11.5 |
| Recommendations from history / feed | §7.4, §16 |
| Login deferred until order | §7.7, §18, Seq 11.3 |
| If unavailable → suggest other sites | §7.1 FR-CAT-04, Seq 11.2 |
| Personalized custom order | §7.6 FR-ORD-03 |
| User criteria + Email/SMS alerts | §7.5, §17 |
| Digital behavior → digital profile (first-party / cookie guest) | §16, §18 |
| Always owned + external; owned in-stock ranked first | §7.2, §7.3, §15 |
| Vector DB + NLP/LLM search | §15, FR-SRCH-* |

---

*End of Phase 1 Software Engineering Document (v0.1.0)*
