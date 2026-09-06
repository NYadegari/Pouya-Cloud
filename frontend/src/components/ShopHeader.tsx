"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { cart } from "@/lib/cart";
import {
  getCachedAuthenticated,
  setCachedAuthenticated,
} from "@/lib/authCache";

type Props = {
  active?: "home" | "foryou" | "shop" | "cart" | "account" | "orders";
};

export function ShopHeader({ active = "home" }: Props) {
  const cached = getCachedAuthenticated();
  const [authenticated, setAuthenticated] = useState(() => cached === true);
  const [authReady, setAuthReady] = useState(() => cached !== null);
  const [cartCount, setCartCount] = useState(0);

  const applyAuth = useCallback((value: boolean) => {
    setAuthenticated(value);
    setCachedAuthenticated(value);
    setAuthReady(true);
  }, []);

  const syncAuth = useCallback(() => {
    api
      .session()
      .then((s) => applyAuth(Boolean(s.authenticated)))
      .catch(() =>
        api
          .me()
          .then((m) => applyAuth(Boolean(m.authenticated)))
          .catch(() => applyAuth(false))
      );
  }, [applyAuth]);

  useEffect(() => {
    syncAuth();

    const syncCart = () => setCartCount(cart.count());
    syncCart();

    const onAuth = () => syncAuth();
    window.addEventListener("pc-auth-changed", onAuth);
    window.addEventListener("pc-cart-changed", syncCart);
    window.addEventListener("storage", syncCart);
    window.addEventListener("pageshow", onAuth);

    return () => {
      window.removeEventListener("pc-auth-changed", onAuth);
      window.removeEventListener("pc-cart-changed", syncCart);
      window.removeEventListener("storage", syncCart);
      window.removeEventListener("pageshow", onAuth);
    };
  }, [syncAuth]);

  const link = (key: string, href: string, label: string) => (
    <Link
      href={href}
      className={`transition hover:text-white ${
        active === key ? "text-accent" : "text-mute"
      }`}
    >
      {label}
    </Link>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-line/60 bg-ink/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-5">
        <Link href="/shop" className="flex shrink-0 items-center gap-2.5">
          <span className="brand-mark h-8 w-8 text-sm">
            P
          </span>
          <span className="font-display text-sm font-semibold tracking-wide">
            Pouya Cloud
          </span>
        </Link>
        <nav className="flex flex-wrap items-center justify-end gap-3 text-sm sm:gap-4">
          {link("shop", "/shop", "فروشگاه")}
          {link("foryou", "/for-you", "پیشنهادها")}
          {authenticated && link("orders", "/orders", "سفارش‌ها")}
          <Link
            href="/cart"
            className={`relative transition hover:text-white ${
              active === "cart" ? "text-warm" : "text-mute"
            }`}
          >
            سبد
            {cartCount > 0 && (
              <span className="absolute -left-3 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-warm px-1 text-[10px] font-bold text-white shadow-glow-warm">
                {cartCount > 99 ? "۹۹+" : cartCount}
              </span>
            )}
          </Link>
          {!authReady ? (
            <span className="inline-block h-8 w-16 animate-pulse rounded-lg bg-white/5" />
          ) : authenticated ? (
            link("account", "/account", "حساب من")
          ) : (
            <>
              <Link
                href="/auth?next=/shop"
                className="text-mute transition hover:text-white"
              >
                ورود
              </Link>
              <Link
                href="/auth?mode=signup&next=/shop"
                className="rounded-xl bg-gradient-to-l from-accent to-warm px-3.5 py-2 text-xs font-semibold text-white shadow-glow-warm transition hover:opacity-90"
              >
                ثبت‌نام
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
