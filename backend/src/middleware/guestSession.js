import { randomUUID } from "crypto";
import { prisma } from "../db.js";
import { cookiePolicy, setGuestCookie } from "../config/cookies.js";

/**
 * Ensures every visitor has a first-party guest cookie (pc_sid)
 * and a matching DigitalProfile row.
 */
export async function guestSession(req, res, next) {
  try {
    const name = cookiePolicy.guest.name;
    let sessionId = req.cookies?.[name];

    if (!sessionId || typeof sessionId !== "string" || sessionId.length < 8) {
      sessionId = randomUUID();
      setGuestCookie(res, sessionId);
    }

    let profile = await prisma.digitalProfile.findUnique({
      where: { sessionId },
    });

    if (!profile) {
      profile = await prisma.digitalProfile.create({
        data: { sessionId },
      });
    }

    req.guestSessionId = sessionId;
    req.guestProfile = profile;
    next();
  } catch (err) {
    next(err);
  }
}
