import {
  isMelipayamakConfigured,
  isMelipayamakPlainSmsConfigured,
  sendOtpSms,
  sendPlainSms,
  toIranMobile,
} from "./sms/melipayamak.js";

/**
 * Deliver OTP through the chosen channel.
 * - phone → Melipayamak SMS (when configured)
 * - email → stub for now (console); wire SMTP later
 */
export async function deliverOtp({ channel, destination, code }) {
  if (channel === "phone") {
    if (!isMelipayamakConfigured()) {
      if (process.env.NODE_ENV === "production") {
        const err = new Error(
          "SMS provider is not configured (Melipayamak credentials missing)"
        );
        err.status = 503;
        throw err;
      }
      console.warn(
        "[OTP][SMS] Melipayamak not configured — using console fallback"
      );
      console.log(`[OTP] phone:${destination} => ${code}`);
      return { delivered: false, mode: "console-fallback" };
    }

    const result = await sendOtpSms({ to: destination, code });
    console.log(`[OTP][SMS] sent to ${result.to} recId=${result.recId}`);
    return { delivered: true, mode: "melipayamak", ...result };
  }

  // Email channel — stub until email provider is chosen
  console.log(`[OTP][EMAIL] ${destination} => ${code}`);
  return { delivered: false, mode: "console-email-stub" };
}

/**
 * SMS staff login credentials after super-seller application approval.
 * Needs MELIPAYAMAK_FROM (plain SendSMS). Does not fail the approval if SMS fails;
 * caller receives delivery status.
 */
export async function deliverStaffCredentialsSms({
  phone,
  username,
  password,
  panelPath,
  shopName,
}) {
  const mobile = toIranMobile(phone);
  if (!/^09\d{9}$/.test(mobile)) {
    return {
      delivered: false,
      mode: "skipped",
      reason: "شماره موبایل معتبر روی درخواست ثبت نشده است",
    };
  }

  const template =
    process.env.MELIPAYAMAK_STAFF_CREDENTIALS_TEXT ||
    "پویا کلاد — حساب سوپرفروشنده شما فعال شد.\nفروشگاه: {shop}\nنام کاربری: {username}\nرمز: {password}\nورود: {login}\nلغو11";

  const loginHint = panelPath
    ? `pouya.local${panelPath}`
    : "/staff/login";
  const message = template
    .replace(/\\n/g, "\n")
    .replace("{shop}", String(shopName || "—"))
    .replace("{username}", String(username))
    .replace("{password}", String(password))
    .replace("{login}", String(loginHint));

  if (!isMelipayamakPlainSmsConfigured()) {
    if (process.env.NODE_ENV === "production") {
      return {
        delivered: false,
        mode: "unconfigured",
        reason:
          "پیامک متنی پیکربندی نشده (MELIPAYAMAK_FROM لازم است)",
        to: mobile,
      };
    }
    console.warn(
      "[STAFF][SMS] Melipayamak plain SMS not configured — console fallback"
    );
    console.log(`[STAFF][SMS] to:${mobile}\n${message}`);
    return {
      delivered: false,
      mode: "console-fallback",
      to: mobile,
    };
  }

  try {
    const result = await sendPlainSms({ to: mobile, text: message });
    console.log(
      `[STAFF][SMS] credentials sent to ${result.to} recId=${result.recId}`
    );
    return {
      delivered: true,
      mode: "melipayamak",
      to: result.to,
      recId: result.recId,
    };
  } catch (err) {
    console.error("[STAFF][SMS] failed:", err.message);
    return {
      delivered: false,
      mode: "error",
      to: mobile,
      reason: err.message || "ارسال پیامک ناموفق بود",
    };
  }
}
