"use client";

import {
  FormEvent,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
} from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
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
  IconSearch,
  IconShop,
  IconSpark,
  IconUser,
} from "@/components/icons";
import { CategoryMegaMenu } from "@/components/CategoryMegaMenu";
import { ThemeToggle } from "@/components/ThemeToggle";

type NavKey = "home" | "shop" | "foryou" | "cart" | "orders" | "account";

type Props = {
  active: NavKey;
  children: React.ReactNode;
  wide?: boolean;
  /** Full-bleed content (no main padding) — for landing */
  flush?: boolean;
};

type NavItem = {
  key: NavKey;
  href: string;
  label: string;
  icon: React.ReactNode;
  authOnly?: boolean;
};

const NAV: NavItem[] = [
  {
    key: "shop",
    href: "/shop",
    label: "فروشگاه",
    icon: <IconShop className="h-4 w-4" />,
  },
  {
    key: "foryou",
    href: "/for-you",
    label: "پیشنهادها",
    icon: <IconSpark className="h-4 w-4" />,
  },
  {
    key: "cart",
    href: "/cart",
    label: "سبد خرید",
    icon: <IconCart className="h-4 w-4" />,
  },
  {
    key: "orders",
    href: "/orders",
    label: "سفارش‌ها",
    icon: <IconOrders className="h-4 w-4" />,
    authOnly: true,
  },
  {
    key: "account",
    href: "/account",
    label: "حساب من",
    icon: <IconUser className="h-4 w-4" />,
    authOnly: true,
  },
];

export function AppShell(props: Props) {
  return (
    <Suspense fallback={<div className="storefront min-h-screen bg-ink" />}>
      <AppShellInner {...props} />
    </Suspense>
  );
}

function AppShellInner({ active, children, wide, flush }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [authenticated, setAuthenticated] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");

  useLayoutEffect(() => {
    const cached = getCachedAuthenticated();
    if (cached !== null) {
      setAuthenticated(cached);
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    setQuery(searchParams.get("q") || "");
  }, [searchParams]);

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

  const showAsAuthed = authenticated;
  const visibleNav = NAV.filter((item) => !item.authOnly || showAsAuthed);

  function onSearch(e: FormEvent) {
    e.preventDefault();
    const q = query.trim();
    router.push(q ? `/shop?q=${encodeURIComponent(q)}` : "/shop");
  }

  return (
    <div className="storefront min-h-screen bg-ink text-fg">
      <header className="sticky top-0 z-40 border-b border-line/80 bg-panel shadow-sm">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:gap-4 sm:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-2.5">
            <span className="brand-mark h-9 w-9 text-sm">P</span>
            <div className="hidden sm:block">
              <p className="font-display text-sm font-semibold tracking-wide text-fg">
                Pouya Cloud
              </p>
              <p className="text-[11px] text-mute">فروشگاه هوشمند</p>
            </div>
          </Link>

          <form onSubmit={onSearch} className="relative min-w-0 flex-1">
            <IconSearch className="pointer-events-none absolute right-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-mute" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جستجو"
              className="w-full rounded-full border-0 bg-ink py-2.5 pr-11 pl-4 text-sm text-fg outline-none ring-1 ring-line/60 transition placeholder:text-mute focus:bg-panel focus:ring-accent/40 dark:bg-ink/80"
              aria-label="جستجو"
            />
          </form>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeToggle />

            {!authReady ? (
              <span className="hidden h-10 w-28 animate-pulse rounded-xl bg-line/40 sm:inline-block" />
            ) : showAsAuthed ? (
              <Link
                href="/account"
                className="hidden items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm text-fg transition hover:border-accent/40 hover:text-accent sm:inline-flex"
              >
                <IconUser className="h-5 w-5" />
                <span>حساب من</span>
              </Link>
            ) : (
              <Link
                href="/auth?next=/shop"
                className="inline-flex items-center gap-2 rounded-xl border border-line bg-panel px-2.5 py-2 text-sm text-fg transition hover:border-accent/40 sm:px-3.5"
              >
                <IconUser className="h-5 w-5 text-mute" />
                <span className="hidden sm:inline">ورود | ثبت‌نام</span>
              </Link>
            )}

            <span
              className="mx-0.5 hidden h-6 w-px bg-line sm:block"
              aria-hidden
            />

            <Link
              href="/cart"
              className="relative rounded-xl p-2 text-mute transition hover:bg-ink hover:text-fg"
              aria-label="سبد خرید"
            >
              <IconCart className="h-6 w-6" />
              {cartCount > 0 && (
                <span className="absolute -left-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-warm px-1 text-[10px] font-bold text-white">
                  {cartCount > 99 ? "۹۹+" : cartCount}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="rounded-xl border border-line p-2 text-mute transition hover:text-fg md:hidden"
              aria-label="منو"
            >
              {mobileOpen ? <IconClose /> : <IconMenu />}
            </button>
          </div>
        </div>

        <nav className="relative mx-auto hidden max-w-7xl items-center gap-1 px-4 pb-2.5 sm:px-6 md:flex">
          <CategoryMegaMenu />
          <span className="mx-1 h-4 w-px shrink-0 bg-line" aria-hidden />
          <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          {visibleNav
            .filter((item) => item.key !== "cart")
            .map((item) => {
            const isActive = active === item.key;
            return (
              <Link
                key={item.key}
                href={item.href}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] transition ${
                  isActive
                    ? "bg-accent/10 font-medium text-accent"
                    : "text-mute hover:bg-ink hover:text-fg"
                }`}
              >
                {item.icon}
                {item.label}
              </Link>
            );
          })}
          </div>
        </nav>

        {mobileOpen && (
          <nav className="space-y-1 border-t border-line px-3 py-3 md:hidden">
            <CategoryMegaMenu
              mobile
              onNavigate={() => setMobileOpen(false)}
            />
            <div className="my-2 border-t border-line" />
            {visibleNav.map((item) => {
              const isActive = active === item.key;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${
                    isActive
                      ? "bg-accent/10 font-medium text-accent"
                      : "text-mute hover:bg-ink hover:text-fg"
                  }`}
                >
                  {item.icon}
                  <span className="flex-1">{item.label}</span>
                  {item.key === "cart" && cartCount > 0 && (
                    <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-warm px-1.5 text-[10px] font-bold text-white">
                      {cartCount > 99 ? "۹۹+" : cartCount}
                    </span>
                  )}
                </Link>
              );
            })}
            {!showAsAuthed && authReady && (
              <Link
                href="/auth?mode=signup&next=/shop"
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-accent"
              >
                <IconSpark className="h-4 w-4" />
                ثبت‌نام
              </Link>
            )}
          </nav>
        )}
      </header>

      <main
        className={
          flush
            ? "flex-1"
            : `flex-1 px-4 py-6 sm:px-6 sm:py-8 ${
                wide ? "mx-auto w-full max-w-7xl" : "mx-auto w-full max-w-6xl"
              }`
        }
      >
        {children}
      </main>
    </div>
  );
}
