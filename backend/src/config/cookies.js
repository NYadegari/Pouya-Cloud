export const cookiePolicy = {
  guest: {
    name: process.env.GUEST_COOKIE_NAME || "pc_sid",
    maxAgeMs:
      Number(process.env.GUEST_COOKIE_MAX_AGE_DAYS || 180) * 24 * 60 * 60 * 1000,
  },
  auth: {
    name: process.env.AUTH_COOKIE_NAME || "pc_token",
    maxAgeMs:
      Number(process.env.AUTH_COOKIE_MAX_AGE_DAYS || 30) * 24 * 60 * 60 * 1000,
  },
  admin: {
    name: process.env.ADMIN_COOKIE_NAME || "pc_admin",
    maxAgeMs:
      Number(process.env.ADMIN_COOKIE_MAX_AGE_DAYS || 7) * 24 * 60 * 60 * 1000,
  },
};

/** Shared cookie flags for Phase 0 */
export function baseCookieOptions() {
  const isProd = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
  };
}

export function setGuestCookie(res, sessionId) {
  res.cookie(cookiePolicy.guest.name, sessionId, {
    ...baseCookieOptions(),
    maxAge: cookiePolicy.guest.maxAgeMs,
  });
}

export function setAuthCookie(res, token) {
  res.cookie(cookiePolicy.auth.name, token, {
    ...baseCookieOptions(),
    maxAge: cookiePolicy.auth.maxAgeMs,
  });
}

export function clearAuthCookie(res) {
  res.clearCookie(cookiePolicy.auth.name, {
    ...baseCookieOptions(),
  });
}

export function setAdminCookie(res, token) {
  res.cookie(cookiePolicy.admin.name, token, {
    ...baseCookieOptions(),
    maxAge: cookiePolicy.admin.maxAgeMs,
  });
}

export function clearAdminCookie(res) {
  res.clearCookie(cookiePolicy.admin.name, {
    ...baseCookieOptions(),
  });
}
