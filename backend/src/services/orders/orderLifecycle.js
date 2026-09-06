/**
 * Shared customer-order lifecycle for catalog + custom-text orders.
 *
 * pending_approval → awaiting_payment → shipping → delivered
 * (+ cancelled)
 */

export const ORDER_PIPELINE = [
  "pending_approval",
  "awaiting_payment",
  "shipping",
  "delivered",
];

/** Statuses platform staff may set in the admin panel */
export const PLATFORM_ORDER_STATUSES = [
  ...ORDER_PIPELINE,
  "cancelled",
];

export const ORDER_STATUS_META = {
  pending_approval: {
    label: "در انتظار تأیید",
    step: 1,
    description: "سفارش ثبت شد و منتظر تأیید اپراتور / ادمین است.",
  },
  awaiting_payment: {
    label: "در انتظار پرداخت",
    step: 2,
    description: "سفارش تأیید شد؛ می‌توانید پرداخت را انجام دهید.",
  },
  shipping: {
    label: "ارسال",
    step: 3,
    description: "پرداخت انجام شد و سفارش در مرحله ارسال است.",
  },
  delivered: {
    label: "تحویل",
    step: 4,
    description: "سفارش تحویل داده شده است.",
  },
  cancelled: {
    label: "لغو شده",
    step: -1,
    description: "این سفارش لغو شده است.",
  },
  // Legacy aliases (read/display only)
  pending: {
    label: "در انتظار تأیید",
    step: 1,
    description: "سفارش قدیمی — معادل در انتظار تأیید.",
  },
  submitted: {
    label: "در انتظار تأیید",
    step: 1,
    description: "درخواست ثبت شد و منتظر تأیید است.",
  },
  reviewing: {
    label: "در انتظار تأیید",
    step: 1,
    description: "در حال بررسی توسط تیم پلتفرم.",
  },
  proposed: {
    label: "در انتظار تأیید",
    step: 1,
    description: "پیشنهاد آماده است؛ منتظر تأیید نهایی.",
  },
  paid: {
    label: "ارسال",
    step: 3,
    description: "پرداخت شده — در مرحله ارسال.",
  },
  confirmed: {
    label: "ارسال",
    step: 3,
    description: "تأیید و آماده‌سازی / ارسال.",
  },
  fulfilled: {
    label: "تحویل",
    step: 4,
    description: "تکمیل / تحویل شده.",
  },
  closed: {
    label: "تحویل",
    step: 4,
    description: "بسته / تحویل شده.",
  },
};

const LEGACY_TO_CANONICAL = {
  pending: "pending_approval",
  submitted: "pending_approval",
  reviewing: "pending_approval",
  proposed: "pending_approval",
  paid: "shipping",
  confirmed: "shipping",
  fulfilled: "delivered",
  closed: "delivered",
};

export function canonicalOrderStatus(status) {
  const s = String(status || "");
  return LEGACY_TO_CANONICAL[s] || s;
}

export function buildOrderTimeline(status) {
  const canonical = canonicalOrderStatus(status);
  const meta = ORDER_STATUS_META[canonical] || ORDER_STATUS_META[status] || {
    step: 0,
  };
  return ORDER_PIPELINE.map((key) => {
    const m = ORDER_STATUS_META[key];
    let state = "upcoming";
    if (canonical === "cancelled") {
      state = key === "pending_approval" ? "done" : "skipped";
    } else if (meta.step > m.step) state = "done";
    else if (meta.step === m.step) state = "current";
    return { key, label: m.label, state };
  });
}

export function orderStatusLabel(status) {
  const c = canonicalOrderStatus(status);
  return (
    ORDER_STATUS_META[c]?.label ||
    ORDER_STATUS_META[status]?.label ||
    status
  );
}

export function orderStatusDescription(status) {
  const c = canonicalOrderStatus(status);
  return (
    ORDER_STATUS_META[c]?.description ||
    ORDER_STATUS_META[status]?.description ||
    ""
  );
}

export function canPayOrder(status) {
  return canonicalOrderStatus(status) === "awaiting_payment";
}

export function canCancelOrder(status) {
  const c = canonicalOrderStatus(status);
  return c === "pending_approval" || c === "awaiting_payment";
}

/**
 * Statuses platform staff may choose in the admin panel, given current status.
 * - Before approve: only approve (→ awaiting_payment) or cancel
 * - After approve: payment and later stages (no return to pending_approval)
 * - After customer payment (shipping+): cannot set back to awaiting_payment
 */
export function allowedAdminOrderStatuses(currentStatus) {
  const c = canonicalOrderStatus(currentStatus);
  switch (c) {
    case "pending_approval":
      return ["pending_approval", "awaiting_payment", "cancelled"];
    case "awaiting_payment":
      return ["awaiting_payment", "shipping", "delivered", "cancelled"];
    case "shipping":
      return ["shipping", "delivered", "cancelled"];
    case "delivered":
      return ["delivered"];
    case "cancelled":
      return ["cancelled"];
    default:
      return [...PLATFORM_ORDER_STATUSES];
  }
}

export function canAdminSetOrderStatus(fromStatus, toStatus) {
  const to = String(toStatus || "");
  return allowedAdminOrderStatuses(fromStatus).includes(to);
}
