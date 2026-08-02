import {
  isMelipayamakConfigured,
  sendOtpSms,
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
