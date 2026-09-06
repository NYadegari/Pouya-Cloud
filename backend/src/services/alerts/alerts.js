import { prisma } from "../../db.js";

export function publicAlert(alert) {
  return {
    id: alert.id,
    title: alert.title,
    criteria: JSON.parse(alert.criteria || "{}"),
    status: alert.status,
    notifyEmail: alert.notifyEmail,
    notifySms: alert.notifySms,
    activatedAt: alert.activatedAt,
    userId: alert.userId,
    sessionId: alert.sessionId,
    createdAt: alert.createdAt,
    updatedAt: alert.updatedAt,
  };
}

/** Move guest draft alerts onto the authenticated user after login/register. */
export async function claimGuestAlerts({
  userId,
  fromSessionId,
  toSessionId,
}) {
  if (!fromSessionId) return { count: 0 };

  const result = await prisma.alert.updateMany({
    where: {
      sessionId: fromSessionId,
      OR: [{ userId: null }, { userId }],
    },
    data: {
      userId,
      sessionId: toSessionId || fromSessionId,
    },
  });

  return { count: result.count };
}

export async function assertAlertAccess(alert, { user, guestSessionId }) {
  if (!alert) {
    const err = new Error("Alert not found");
    err.status = 404;
    throw err;
  }

  if (user && alert.userId === user.id) return true;
  if (
    alert.status === "draft" &&
    alert.sessionId &&
    alert.sessionId === guestSessionId &&
    (!alert.userId || (user && alert.userId === user.id))
  ) {
    return true;
  }

  const err = new Error("Forbidden");
  err.status = 403;
  throw err;
}
