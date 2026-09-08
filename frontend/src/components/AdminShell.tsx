"use client";

import { useEffect, useState } from "react";
import {
  IconBox,
  IconChat,
  IconClose,
  IconLogout,
  IconMenu,
  IconOrders,
  IconShop,
  IconUsers,
} from "@/components/icons";
import { ThemeToggle } from "@/components/ThemeToggle";

type Tab = "products" | "orders" | "social" | "staff" | "applications";

type TabItem = {
  id: Tab;
  label: string;
  icon: React.ReactNode;
  badge?: number;
};

type Props = {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
  adminName: string;
  adminRoleLabel?: string;
  /** Shop name for shop-scoped panels (super-seller / seller / support). */
  shopName?: string | null;
  onLogout: () => void;
  tabs: TabItem[];
  children: React.ReactNode;
};

export function AdminShell({
  activeTab,
  onTabChange,
  adminName,
  adminRoleLabel,
  shopName,
  onLogout,
  tabs,
  children,
}: Props) {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [activeTab]);

  const sidebar = (
    <aside className="flex h-full w-[260px] flex-col overflow-hidden border-l border-line/50 bg-sidebar">
      <div className="shrink-0 border-b border-line/50 px-5 py-5">
        <a href="/staff/login" className="flex items-center gap-3">
          <span className="brand-mark h-9 w-9 text-sm">P</span>
          <div className="min-w-0">
            <p className="font-display text-sm font-semibold text-fg">
              پنل کارکنان
            </p>
            <p className="truncate text-[11px] text-mute">
              {shopName || "Pouya Cloud"}
            </p>
          </div>
        </a>
        {shopName && (
          <div className="mt-3 rounded-xl border border-warm/25 bg-warm/10 px-3 py-2">
            <p className="text-[10px] text-warm/80">فروشگاه</p>
            <p className="truncate text-xs font-medium text-fg">
              {shopName}
            </p>
          </div>
        )}
      </div>

      <nav className="min-h-0 flex-1 space-y-1 overflow-hidden px-3 py-4">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`sidebar-link w-full ${isActive ? "sidebar-link-active" : ""}`}
            >
              {tab.icon}
              <span className="flex-1 text-right">{tab.label}</span>
              {tab.badge != null && tab.badge > 0 && (
                <span className="badge-warm">{tab.badge}</span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="shrink-0 space-y-1 border-t border-line/50 px-3 py-4">
        <a href="/" className="sidebar-link">
          <IconShop />
          <span>فروشگاه مشتری</span>
        </a>
        <button
          type="button"
          onClick={onLogout}
          className="sidebar-link w-full text-danger hover:text-danger-dim"
        >
          <IconLogout />
          <span>خروج</span>
        </button>
      </div>
    </aside>
  );

  return (
    <div className="min-h-screen bg-ink text-fg">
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
        <header className="sticky top-0 z-30 border-b border-line/50 bg-panel/90 backdrop-blur-xl">
          <div className="flex h-14 items-center gap-3 px-4 lg:h-16 lg:px-6">
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="rounded-xl border border-line/70 p-2 text-mute hover:text-fg lg:hidden"
              aria-label="منو"
            >
              {mobileOpen ? <IconClose /> : <IconMenu />}
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs text-warm">
                {shopName ? `فروشگاه · ${shopName}` : "پنل مدیریت پلتفرم"}
              </p>
              <p className="truncate font-display text-sm font-semibold text-fg">
                {adminName}
                {adminRoleLabel ? ` · ${adminRoleLabel}` : ""}
              </p>
            </div>
            <ThemeToggle />
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}

export const ADMIN_TAB_ICONS = {
  products: <IconBox />,
  orders: <IconOrders />,
  social: <IconChat />,
  staff: <IconUsers />,
  applications: <IconUsers />,
};
