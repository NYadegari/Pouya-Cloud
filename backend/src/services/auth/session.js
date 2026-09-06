import { randomUUID } from "crypto";
import { prisma } from "../../db.js";
import {
  signAuthToken,
  createAuthSession,
} from "../../middleware/auth.js";
import { setAuthCookie, setGuestCookie } from "../../config/cookies.js";
import { mergeGuestIntoUser } from "./merge.js";
import { claimGuestAlerts } from "../alerts/alerts.js";
import { logAuth } from "./authLog.js";

/**
 * After successful register/login/OTP verify:
 * 1) merge guest profile + behavior into User
 * 2) claim draft alerts from guest session
 * 3) rotate guest cookie (bind new sid to profile)
 * 4) issue JWT + AuthSession row
 */
export async function establishAuthSession({
  res,
  req,
  user,
  guestSessionId,
  rotateGuestCookie = true,
  mode = "login",
}) {
  const previousSessionId = guestSessionId || null;

  await mergeGuestIntoUser({
    userId: user.id,
    guestSessionId: previousSessionId,
  });

  let sessionId = previousSessionId;

  if (rotateGuestCookie) {
    sessionId = randomUUID();
    const profile = await prisma.digitalProfile.findUnique({
      where: { userId: user.id },
    });
    // Free sessionId if an orphan guest row somehow holds it (defensive)
    await prisma.digitalProfile.updateMany({
      where: { sessionId, NOT: { userId: user.id } },
      data: { sessionId: null },
    });
    if (profile) {
      await prisma.digitalProfile.update({
        where: { id: profile.id },
        data: { sessionId },
      });
    } else {
      await prisma.digitalProfile.create({
        data: { userId: user.id, sessionId },
      });
    }
    setGuestCookie(res, sessionId);
  }

  await claimGuestAlerts({
    userId: user.id,
    fromSessionId: previousSessionId,
    toSessionId: sessionId,
  });

  const { token, jti, expiresAt } = await signAuthToken(user.id);
  await createAuthSession({
    userId: user.id,
    jti,
    expiresAt,
    userAgent: req?.headers?.["user-agent"],
    ip: req?.ip,
  });
  setAuthCookie(res, token);

  logAuth("session_established", {
    mode,
    userId: user.id,
    jti,
    rotatedGuestCookie: rotateGuestCookie,
  });

  const profile = await prisma.digitalProfile.findUnique({
    where: { userId: user.id },
  });

  return {
    guestSessionId: sessionId,
    profile,
    jti,
  };
}

export function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    phone: user.phone,
    firstName: user.firstName || null,
    lastName: user.lastName || null,
    address: user.address || null,
    postalCode: user.postalCode || null,
    landline: user.landline || null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export function publicProfile(profile) {
  if (!profile) return null;
  return {
    id: profile.id,
    sessionId: profile.sessionId,
    userId: profile.userId,
    preferences: JSON.parse(profile.preferences || "{}"),
    affinityScores: JSON.parse(profile.affinityScores || "{}"),
  };
}
