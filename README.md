# Pouya Cloud

Hybrid marketplace — Phase 0/1 focuses on **User Management** (guest cookie + OTP via email **or** phone).

## Structure

| Path | Role |
| --- | --- |
| `backend/` | Node.js Express API + Prisma (SQLite) |
| `frontend/` | Next.js dark UI |
| `docs/` | Phase 1 SE documentation |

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

## Useful API routes

- `POST /api/auth/otp/request` `{ "email": "…" }` or `{ "phone": "…" }`
- `POST /api/auth/otp/verify` `{ "email"|"phone", "code" }`
- `GET /api/me`
- `POST /api/events` `{ "type": "product_viewed", "payload": {} }`
- `POST /api/auth/logout`
