"use client";

import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { api } from "@/lib/api";
import { cart } from "@/lib/cart";
import {
  getCachedAuthenticated,
  setCachedAuthenticated,
} from "@/lib/authCache";
import {
  IconCart,
  IconClose,
  IconMenu,
  IconOrders,
  IconShop,
  IconSpark,
  IconUser,
} from "@/components/icons";

type NavKey = "shop" | "foryou" | "cart" | "orders" | "account";

type Props = {
  active: NavKey;
  children: React.ReactNode;
  wide?: boolean;
};

type NavItem = {
  key: NavKey;
  href: string;
  label: string;
  icon: React.ReactNode;
  authOnly?: boolean;
};

const NAV: NavItem[] = [
  { key: "shop", href: "/shop", label: "فروشگاه", icon: <IconShop /> },
  { key: "foryou", href: "/for-you", label: "پیشنهادها", icon: <IconSpark /> },
  { key: "cart", href: "/cart", label: "سبد خرید", icon: <IconCart /> },
  {
    key: "orders",
    href: "/orders",
    label: "سفارش‌ها",
    icon: <IconOrders />,
    authOnly: true,
  },
  {
    key: "account",
    href: "/account",
    label: "حساب من",
    icon: <IconUser />,
    authOnly: true,
  },
];

export function AppShell({ active, children, wide }: Props) {
  const pathname = usePathname();
  const [authenticated, setAuthenticated] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);

  useLayoutEffect(() => {
    const cached = getCachedAuthenticated();
    if (cached !== null) {
      setAuthenticated(cached);
      setAuthReady(true);
    }
  }, []);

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

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Keep last-known auth while revalidating — never flash guest UI for a logged-in user
  const showAsAuthed = authenticated;
  const visibleNav = NAV.filter((item) => !item.authOnly || showAsAuthed);

  const sidebar = (
    <aside className="flex h-full w-[260px] flex-col overflow-hidden border-l border-line/50 bg-sidebar">
      <div className="shrink-0 border-b border-line/50 px-5 py-5">
        <Link href="/shop" className="flex items-center gap-3">
          <span className="brand-mark h-9 w-9 text-sm">
            P
          </span>
          <div>
            <p className="font-display text-sm font-semibold tracking-wide text-white">
              Pouya Cloud
            </p>
            <p className="text-[11px] text-mute">فروشگاه هوشمند</p>
          </div>
        </Link>
      </div>

      <nav className="min-h-0 flex-1 space-y-1 overflow-hidden px-3 py-4">
        {visibleNav.map((item) => {
          const isActive = active === item.key;
          return (
            <Link
              key={item.key}
              href={item.href}
              className={`sidebar-link ${isActive ? "sidebar-link-active" : ""}`}
            >
              {item.icon}
              <span className="flex-1">{item.label}</span>
              {item.key === "cart" && cartCount > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-warm px-1.5 text-[10px] font-bold text-white shadow-glow-warm">
                  {cartCount > 99 ? "۹۹+" : cartCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="shrink-0 space-y-1 border-t border-line/50 px-3 py-4">
        {!authReady ? (
          <div className="mx-3 h-10 animate-pulse rounded-xl bg-white/5" />
        ) : showAsAuthed ? (
          <Link href="/account" className="sidebar-link">
            <IconUser />
            <span>پروفایل</span>
          </Link>
        ) : (
          <>
            <Link href="/auth?next=/shop" className="sidebar-link">
              <IconUser />
              <span>ورود</span>
            </Link>
            <Link
              href="/auth?mode=signup&next=/shop"
              className="sidebar-link sidebar-link-accent"
            >
              <IconSpark className="h-5 w-5" />
              <span>ثبت‌نام</span>
            </Link>
          </>
        )}
      </div>
    </aside>
  );

  return (
    <div className="min-h-screen">
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-ink/70 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden
        />
      )}

      <div
        className={`fixed inset-y-0 right-0 z-50 h-dvh transition-transform duration-300 ${
          mobileOpen ? "translate-x-0" : "translate-x-full lg:translate-x-0"
        }`}
      >
        {sidebar}
      </div>

      <div className="flex min-w-0 flex-col lg:pr-[260px]">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line/50 bg-ink/85 px-4 backdrop-blur-xl lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="rounded-xl border border-line/70 p-2 text-mute hover:text-white"
            aria-label="منو"
          >
            {mobileOpen ? <IconClose /> : <IconMenu />}
          </button>
          <Link href="/shop" className="font-display text-sm font-semibold">
            Pouya Cloud
          </Link>
        </header>

        <main
          className={`flex-1 px-4 py-6 sm:px-6 sm:py-8 ${
            wide ? "mx-auto w-full max-w-7xl" : "mx-auto w-full max-w-6xl"
          }`}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
