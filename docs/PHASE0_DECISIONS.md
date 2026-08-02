# Phase 0 — Auth & cookie decisions

| Topic | Decision |
| --- | --- |
| Required identity | Exactly one of **email** or **phone** |
| Auth method | OTP to the chosen channel, then code verification |
| Guest identity | Cookie `pc_sid` (UUID), HttpOnly, SameSite=Lax, Secure in production, max-age 180 days |
| Auth session | Cookie `pc_token` (JWT HS256), HttpOnly, SameSite=Lax, max-age 30 days |
| Digital behavior scope | First-party on-site events only |
| Post-login merge | Guest `DigitalProfile` + `BehaviorEvent`s merge onto authenticated `User` |
| OTP delivery (phone) | **Melipayamak** REST (`BaseServiceNumber` preferred, else `SendSMS`) |
| OTP delivery (email) | Console stub until email provider is chosen |
| Melipayamak credentials | `MELIPAYAMAK_USERNAME`, `MELIPAYAMAK_PASSWORD`, plus `MELIPAYAMAK_BODY_ID` **or** `MELIPAYAMAK_FROM` |
| Database (Phase 0/1) | SQLite via Prisma (swap to PostgreSQL later without redesigning models) |
