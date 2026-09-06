import { prisma } from "../../db.js";

/**
 * After auth: attach guest DigitalProfile + events to the User.
 * - If user already has a profile, merge guest prefs/events into it and drop guest row.
 * - Else bind guest profile.userId and clear sessionId (cookie stays for analytics continuity).
 */
export async function mergeGuestIntoUser({ userId, guestSessionId }) {
  if (!guestSessionId) return null;

  const guest = await prisma.digitalProfile.findUnique({
    where: { sessionId: guestSessionId },
  });
  if (!guest) return null;

  // Already bound to this user
  if (guest.userId === userId) {
    return guest;
  }

  const existing = await prisma.digitalProfile.findUnique({
    where: { userId },
  });

  if (!existing) {
    await prisma.$transaction([
      prisma.digitalProfile.update({
        where: { id: guest.id },
        data: {
          userId,
          // keep sessionId so cookie still resolves during this browser life
        },
      }),
      prisma.behaviorEvent.updateMany({
        where: { profileId: guest.id },
        data: { userId },
      }),
    ]);
    return prisma.digitalProfile.findUnique({ where: { userId } });
  }

  // Merge JSON blobs (shallow)
  const guestPrefs = safeJson(guest.preferences);
  const userPrefs = safeJson(existing.preferences);
  const guestAff = safeJson(guest.affinityScores);
  const userAff = safeJson(existing.affinityScores);

  // Merge JSON blobs (shallow).
  // IMPORTANT: clear guest.sessionId BEFORE assigning it to existing —
  // SQLite enforces UNIQUE per-statement inside a transaction.
  const takeSessionId = guest.sessionId || existing.sessionId;

  await prisma.$transaction([
    prisma.behaviorEvent.updateMany({
      where: { profileId: guest.id },
      data: { profileId: existing.id, userId },
    }),
    prisma.digitalProfile.update({
      where: { id: guest.id },
      data: { sessionId: null, userId: null },
    }),
    prisma.digitalProfile.update({
      where: { id: existing.id },
      data: {
        preferences: JSON.stringify({ ...guestPrefs, ...userPrefs }),
        affinityScores: JSON.stringify({ ...guestAff, ...userAff }),
        sessionId: takeSessionId,
      },
    }),
    prisma.digitalProfile.delete({ where: { id: guest.id } }),
  ]);

  return prisma.digitalProfile.findUnique({ where: { userId } });
}

function safeJson(value) {
  try {
    return JSON.parse(value || "{}");
  } catch {
    return {};
  }
}

export async function findOrCreateUserByDestination({ channel, destination }) {
  if (channel === "email") {
    const existing = await prisma.user.findUnique({
      where: { email: destination },
    });
    if (existing) return { user: existing, isNew: false };
    const user = await prisma.user.create({ data: { email: destination } });
    return { user, isNew: true };
  }

  const existing = await prisma.user.findUnique({
    where: { phone: destination },
  });
  if (existing) return { user: existing, isNew: false };
  const user = await prisma.user.create({ data: { phone: destination } });
  return { user, isNew: true };
}
