"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { api } from "@/lib/api";
import { cart } from "@/lib/cart";

type Props = {
  active?: "home" | "foryou" | "shop" | "cart" | "account" | "orders";
};

export function ShopHeader({ active = "home" }: Props) {
  const pathname = usePathname();
  const [authenticated, setAuthenticated] = useState(false);
  const [cartCount, setCartCount] = useState(0);

  const syncAuth = useCallback(() => {
    api
      .session()
      .then((s) => setAuthenticated(Boolean(s.authenticated)))
      .catch(() =>
        api
          .me()
          .then((m) => setAuthenticated(Boolean(m.authenticated)))
          .catch(() => setAuthenticated(false))
      );
  }, []);

  useEffect(() => {
    syncAuth();

    const syncCart = () => setCartCount(cart.count());
    syncCart();

    const onAuth = () => syncAuth();
    window.addEventListener("pc-auth-changed", onAuth);
    window.addEventListener("pc-cart-changed", syncCart);
    window.addEventListener("storage", syncCart);
    window.addEventListener("pageshow", onAuth);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") onAuth();
    });

    return () => {
      window.removeEventListener("pc-auth-changed", onAuth);
      window.removeEventListener("pc-cart-changed", syncCart);
      window.removeEventListener("storage", syncCart);
      window.removeEventListener("pageshow", onAuth);
    };
  }, [syncAuth, pathname]);

  const link = (key: string, href: string, label: string) => (
    <a
      href={href}
      className={`transition hover:text-white ${
        active === key ? "text-accent" : "text-mute"
      }`}
    >
      {label}
    </a>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-line/60 bg-ink/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-5">
        <a href="/shop" className="flex shrink-0 items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent font-display text-sm font-bold text-ink">
            P
          </span>
          <span className="font-display text-sm font-semibold tracking-wide">
            Pouya Cloud
          </span>
        </a>
        <nav className="flex flex-wrap items-center justify-end gap-3 text-sm sm:gap-4">
          {link("shop", "/shop", "فروشگاه")}
          {link("foryou", "/for-you", "پیشنهادها")}
          {authenticated && link("orders", "/orders", "سفارش‌ها")}
          <a
            href="/cart"
            className={`relative transition hover:text-white ${
              active === "cart" ? "text-accent" : "text-mute"
            }`}
          >
            سبد
            {cartCount > 0 && (
              <span className="absolute -left-3 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-ink">
                {cartCount > 99 ? "۹۹+" : cartCount}
              </span>
            )}
          </a>
          {authenticated ? (
            link("account", "/account", "حساب من")
          ) : (
            <>
              <a
                href="/auth?next=/shop"
                className="text-mute transition hover:text-white"
              >
                ورود
              </a>
              <a
                href="/auth?mode=signup&next=/shop"
                className="rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-ink transition hover:bg-accent-dim"
              >
                ثبت‌نام
              </a>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
