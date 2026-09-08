# Phase 0 — Auth & cookie decisions

| Topic | Decision |
| --- | --- |
| Required identity | Exactly one of **email** or **phone** |
| Auth method | OTP to the chosen channel, then code verification (**no password** in Phase 0–4) |
| Named auth endpoints | `POST /api/auth/register` (new only), `POST /api/auth/login` (existing only), plus `otp/request` + `otp/verify` (find-or-create) |
| Guest identity | Cookie `pc_sid` (UUID), HttpOnly, SameSite=Lax, Secure in production, max-age 180 days |
| Auth session | Cookie `pc_token` (JWT HS256), HttpOnly, SameSite=Lax, max-age 30 days |
| Post-login cookie | Guest profile is **merged**, then `pc_sid` is **rotated** and rebound to the user profile |
| Digital behavior scope | First-party on-site events only |
| Post-login merge | Guest `DigitalProfile` + `BehaviorEvent`s (+ draft `Alert`s) merge onto authenticated `User` |
| OTP delivery (phone) | **Melipayamak** REST (`BaseServiceNumber` preferred, else `SendSMS`) |
| OTP delivery (email) | Console stub until email provider is chosen |
| Melipayamak credentials | `MELIPAYAMAK_USERNAME`, `MELIPAYAMAK_PASSWORD`, plus `MELIPAYAMAK_BODY_ID` **or** `MELIPAYAMAK_FROM` |
| Database (Phase 0/1) | **Four** SQLite files via Prisma (`users` / `catalog` / `external` / `orders`); swap to PostgreSQL later without redesigning models |
| Staff auth (later phases) | Separate cookie `pc_admin` (JWT); username/password; not OTP — see [`../reference/ROLES_AND_PERMISSIONS.md`](../reference/ROLES_AND_PERMISSIONS.md) |

## Phase 4 — Authorization (locked)

| Topic | Decision |
| --- | --- |
| `requireAuth` | Orders, custom orders, alert **activation** / management of active alerts |
| Public | Catalog browse/search/PDP, base feed, event tracking, alert **draft** create |
| Soft-gate alerts | Guests may create/edit **draft** alerts; SMS/Email channels enable only after auth via `POST /api/alerts/:id/activate` |

## Phase 5 — Account management (locked)

| Topic | Decision |
| --- | --- |
| Profile | `GET/PATCH /api/me` — preferences + shipping profile fields |
| Required profile | `firstName`, `lastName`, `address`, `postalCode` (10 digits), **`phone` (mandatory)** |
| Optional profile | `email`, `landline` (تلفن ثابت) |
| Completeness | `profileCompleteness` on `/api/me`; warn in Account UI when incomplete |
| Identity change | `POST /api/me/identity/request` + `confirm` with OTP; phone and email may coexist |
| Sessions | DB-backed `AuthSession` (JWT `jti`); list / revoke one / revoke-all |
| Data rights | `GET /api/me/export`, `DELETE /api/me` |

## Phase 6 — Security & quality (locked)

| Topic | Decision |
| --- | --- |
| OTP | TTL + max 5 verify attempts + per-destination cooldown + rate limit |
| Auth logging | Structured JSON logs (`scope: auth`) without codes/secrets |
| Tests | `npm test` covers OTP helpers + guest→user merge |
