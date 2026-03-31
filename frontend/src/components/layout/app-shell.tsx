"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo } from "react";
import { useAuth } from "@/components/providers/auth-provider";
import { QuickSearch } from "@/components/layout/quick-search";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { NAV_ITEMS } from "@/lib/navigation";
import { APP_NAME } from "@/lib/config";
import { clsx } from "@/lib/utils";
import { useI18n } from "@/components/providers/i18n-provider";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loading, hasPermission, logout } = useAuth();
  const { t } = useI18n();
  const pathname = usePathname();
  const router = useRouter();

  const filteredNavItems = useMemo(
    () =>
      NAV_ITEMS.filter((item) => {
        const permissionAllowed = hasPermission(item.permissions);
        const roleAllowed = !item.roles || item.roles.some((role) => user?.roles.includes(role));
        return permissionAllowed && roleAllowed;
      }),
    [hasPermission, user?.roles],
  );

  if (loading) {
    return <div className="fullscreen-state">{t("app.loadingWorkspace")}</div>;
  }

  if (!user) {
    if (pathname !== "/login") {
      router.replace("/login");
    }
    return <div className="fullscreen-state">{t("app.redirectingToLogin")}</div>;
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-logo">💧</span>
          <div>
            <strong>{APP_NAME}</strong>
            <small>{t("app.operationsConsole")}</small>
          </div>
        </div>

        <nav>
          {filteredNavItems.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link key={item.href} href={item.href} className={clsx("nav-item", active && "active")}>
                <span>{item.icon}</span>
                <span>{t(`nav.${item.label}`, undefined, item.label)}</span>
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div>
            <strong>{user.fullName}</strong>
            <small>{user.roles.join(", ")}</small>
          </div>
          <button
            type="button"
            className="button ghost"
            onClick={async () => {
              await logout();
              router.replace("/login");
            }}
          >
            {t("app.logout")}
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <QuickSearch />
          <div className="topbar-info">
            <LanguageSwitcher />
            <span>{user.email}</span>
          </div>
        </header>
        <main className="main-content">{children}</main>
      </div>
    </div>
  );
}
