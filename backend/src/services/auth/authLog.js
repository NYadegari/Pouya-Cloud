import { prisma } from "../../db.js";

/**
 * Structured auth/security logging (Phase 6).
 * Always logs to stdout; keep payloads free of secrets/OTP codes.
 */
export function logAuth(event, fields = {}) {
  const entry = {
    ts: new Date().toISOString(),
    scope: "auth",
    event,
    ...fields,
  };
  // eslint-disable-next-line no-console
  console.log(JSON.stringify(entry));
}

export async function touchSession(jti) {
  if (!jti) return;
  try {
    await prisma.authSession.updateMany({
      where: { jti, revokedAt: null },
      data: { lastSeenAt: new Date() },
    });
  } catch {
    // ignore
  }
}
