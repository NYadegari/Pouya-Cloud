/** Iranian mobile 09xxxxxxxxx */
export function isIranMobile(phone) {
  return /^09\d{9}$/.test(String(phone || ""));
}

/** Iranian postal code: 10 digits */
export function isIranPostalCode(code) {
  return /^\d{10}$/.test(String(code || "").trim());
}

/**
 * Profile completeness for checkout-ready accounts.
 * Required: firstName, lastName, address, postalCode, phone
 * Optional: email, landline
 */
export function getProfileCompleteness(user) {
  if (!user) {
    return {
      complete: false,
      missing: ["authentication"],
      required: ["firstName", "lastName", "address", "postalCode", "phone"],
      optional: ["email", "landline"],
    };
  }

  const checks = {
    firstName: Boolean(String(user.firstName || "").trim()),
    lastName: Boolean(String(user.lastName || "").trim()),
    address: Boolean(String(user.address || "").trim()),
    postalCode: isIranPostalCode(user.postalCode),
    phone: isIranMobile(user.phone),
  };

  const missing = Object.entries(checks)
    .filter(([, ok]) => !ok)
    .map(([key]) => key);

  return {
    complete: missing.length === 0,
    missing,
    required: ["firstName", "lastName", "address", "postalCode", "phone"],
    optional: ["email", "landline"],
    hasEmail: Boolean(user.email),
    hasLandline: Boolean(String(user.landline || "").trim()),
  };
}
