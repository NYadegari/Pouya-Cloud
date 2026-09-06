"use client";

import { useEffect, useRef } from "react";

type Options = {
  /** Poll interval in ms (default 5s). */
  intervalMs?: number;
  enabled?: boolean;
  /** Also run once as soon as polling becomes enabled. */
  immediate?: boolean;
};

/**
 * Soft-refresh data while the page stays open.
 * Skips ticks when the browser tab is hidden; resumes on focus.
 */
export function useAutoRefresh(
  refresh: () => void | Promise<void>,
  { intervalMs = 5000, enabled = true, immediate = false }: Options = {}
) {
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    let inFlight = false;

    const tick = async () => {
      if (cancelled || inFlight) return;
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "hidden"
      ) {
        return;
      }
      inFlight = true;
      try {
        await refreshRef.current();
      } catch {
        // Next tick retries; avoid noisy UI on transient network errors.
      } finally {
        inFlight = false;
      }
    };

    if (immediate) void tick();

    const id = window.setInterval(() => void tick(), intervalMs);
    const onVisibility = () => {
      if (document.visibilityState === "visible") void tick();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled, intervalMs, immediate]);
}
