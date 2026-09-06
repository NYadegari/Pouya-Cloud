import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { hashOtp, normalizeEmail, normalizePhone } from "../src/services/auth/otp.js";
import {
  findOrCreateUserByDestination,
  mergeGuestIntoUser,
} from "../src/services/auth/merge.js";
import { prisma } from "../src/db.js";
import { randomUUID } from "crypto";

describe("Phase 6 — OTP helpers", () => {
  it("hashes OTP stably", () => {
    assert.equal(hashOtp("123456"), hashOtp("123456"));
    assert.notEqual(hashOtp("123456"), hashOtp("654321"));
  });

  it("normalizes email and Iranian phone", () => {
    assert.equal(normalizeEmail("  A@B.com "), "a@b.com");
    assert.equal(normalizePhone("0912 021 0732"), "09120210732");
  });
});

describe("Phase 6 — guest merge", () => {
  it("merges guest profile events onto user", async () => {
    const sessionId = randomUUID();
    const email = `merge-${Date.now()}@test.local`;

    const guest = await prisma.digitalProfile.create({
      data: {
        sessionId,
        preferences: JSON.stringify({ theme: "dark", lang: "fa" }),
      },
    });
    await prisma.behaviorEvent.create({
      data: {
        type: "home_viewed",
        profileId: guest.id,
        sessionHint: sessionId,
        payload: JSON.stringify({ path: "/" }),
      },
    });

    const { user } = await findOrCreateUserByDestination({
      channel: "email",
      destination: email,
    });
    await mergeGuestIntoUser({ userId: user.id, guestSessionId: sessionId });

    const profile = await prisma.digitalProfile.findUnique({
      where: { userId: user.id },
    });
    assert.ok(profile);
    assert.equal(profile.sessionId, sessionId);
    const prefs = JSON.parse(profile.preferences);
    assert.equal(prefs.theme, "dark");

    const events = await prisma.behaviorEvent.findMany({
      where: { userId: user.id },
    });
    assert.ok(events.length >= 1);

    await prisma.user.delete({ where: { id: user.id } });
  });
});
