/**
 * Melipayamak REST client (OTP SMS)
 * Docs/samples: https://github.com/Melipayamak/melipayamak-node
 *
 * We call REST directly (not the npm soap wrapper) because the published
 * package crashes on modern Node when loading SOAP.
 */

const HOST = "https://rest.payamak-panel.com/api/SendSMS";

function requiredEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    const err = new Error(`Missing SMS config: ${name}`);
    err.status = 500;
    throw err;
  }
  return value;
}

export function isMelipayamakConfigured() {
  return Boolean(
    process.env.MELIPAYAMAK_USERNAME?.trim() &&
      process.env.MELIPAYAMAK_PASSWORD?.trim() &&
      (process.env.MELIPAYAMAK_BODY_ID?.trim() ||
        process.env.MELIPAYAMAK_FROM?.trim())
  );
}

/** Plain SMS (credentials, alerts) needs a dedicated sender line. */
export function isMelipayamakPlainSmsConfigured() {
  return Boolean(
    process.env.MELIPAYAMAK_USERNAME?.trim() &&
      process.env.MELIPAYAMAK_PASSWORD?.trim() &&
      process.env.MELIPAYAMAK_FROM?.trim()
  );
}

/** Normalize to Iranian local format 09xxxxxxxxx when possible */
export function toIranMobile(phone) {
  let digits = String(phone || "").replace(/\D/g, "");
  if (digits.startsWith("98") && digits.length >= 12) {
    digits = `0${digits.slice(2)}`;
  }
  if (digits.length === 10 && digits.startsWith("9")) {
    digits = `0${digits}`;
  }
  return digits;
}

export function assertIranMobile(phone) {
  const mobile = toIranMobile(phone);
  if (!/^09\d{9}$/.test(mobile)) {
    const err = new Error(
      "شماره موبایل معتبر ایرانی لازم است (مثلاً ۰۹۱۲۱۲۳۴۵۶۷)"
    );
    err.status = 400;
    throw err;
  }
  return mobile;
}

async function postForm(method, params) {
  const username = requiredEnv("MELIPAYAMAK_USERNAME");
  const password = requiredEnv("MELIPAYAMAK_PASSWORD");
  const body = new URLSearchParams({
    username,
    password,
    ...params,
  });

  const res = await fetch(`${HOST}/${method}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
    },
    body,
  });

  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    const err = new Error("Melipayamak HTTP error");
    err.status = 502;
    err.details = data;
    throw err;
  }

  return data;
}

/**
 * Send OTP SMS.
 *
 * Preferred: shared service pattern (bodyId) — better for OTP / transactional SMS.
 * Fallback: plain send from dedicated line (MELIPAYAMAK_FROM).
 */
export async function sendOtpSms({ to, code }) {
  const mobile = assertIranMobile(to);

  const bodyId = process.env.MELIPAYAMAK_BODY_ID?.trim();
  const from = process.env.MELIPAYAMAK_FROM?.trim();

  let result;
  if (bodyId) {
    // Pattern SMS: text = template args (OTP). bodyId = approved pattern id in panel.
    result = await postForm("BaseServiceNumber", {
      text: String(code),
      to: mobile,
      bodyId,
    });
  } else if (from) {
    const template =
      process.env.MELIPAYAMAK_OTP_TEXT ||
      "کد تایید پویا کلاد: {code}\nلغو 11";
    const message = template
      .replace(/\\n/g, "\n")
      .replace("{code}", String(code));
    result = await postForm("SendSMS", {
      to: mobile,
      from,
      text: message,
      isFlash: "false",
    });
  } else {
    const err = new Error(
      "Configure MELIPAYAMAK_BODY_ID (recommended) or MELIPAYAMAK_FROM"
    );
    err.status = 500;
    throw err;
  }

  return interpretSendResult(result, mobile);
}

/**
 * Free-text SMS via dedicated line (MELIPAYAMAK_FROM).
 * Used for staff credential delivery after seller-application approval.
 */
export async function sendPlainSms({ to, text }) {
  const mobile = assertIranMobile(to);
  const from = process.env.MELIPAYAMAK_FROM?.trim();
  if (!from) {
    const err = new Error(
      "برای ارسال پیامک متنی، MELIPAYAMAK_FROM را در .env تنظیم کنید"
    );
    err.status = 503;
    throw err;
  }
  const message = String(text || "").trim();
  if (!message) {
    const err = new Error("متن پیامک خالی است");
    err.status = 400;
    throw err;
  }

  const result = await postForm("SendSMS", {
    to: mobile,
    from,
    text: message,
    isFlash: "false",
  });
  return interpretSendResult(result, mobile);
}

function interpretSendResult(result, mobile) {
  // Melipayamak often returns Value/RetStatus/StrRetStatus
  const value = result?.Value ?? result?.value;
  const retStatus = result?.RetStatus ?? result?.retStatus;
  const strStatus = result?.StrRetStatus || result?.strRetStatus || "";
  const ok =
    retStatus === 1 ||
    retStatus === "1" ||
    (typeof value === "string" && /^\d+$/.test(value) && Number(value) > 0) ||
    (typeof value === "number" && value > 0);

  if (!ok) {
    let hint = strStatus || "Failed to send SMS via Melipayamak";
    if (
      String(value) === "-110" ||
      retStatus === 35 ||
      /InvalidData/i.test(strStatus)
    ) {
      hint =
        "Melipayamak rejected credentials/data (InvalidData). " +
        "Use the Web Service password from the panel (not only the login password), " +
        "and confirm webservice access is activated.";
    } else if (/UserNameAndPasswordFailed/i.test(strStatus) || retStatus === 0) {
      hint =
        "Melipayamak username/password failed. Check MELIPAYAMAK_USERNAME and the webservice password.";
    }
    const err = new Error(hint);
    err.status = 502;
    err.details = result;
    throw err;
  }

  return {
    provider: "melipayamak",
    to: mobile,
    recId: value,
    raw: result,
  };
}
