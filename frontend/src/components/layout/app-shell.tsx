"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo } from "react";
import { useAuth } from "@/components/providers/auth-provider";
import { QuickSearch } from "@/components/layout/quick-search";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { NAV_ITEMS } from "@/lib/navigation";
import { APP_NAME } from "@/lib/config";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/providers/i18n-provider";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { LogOut } from "lucide-react";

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
    return (
      <div className="min-h-screen grid place-items-center text-muted-foreground">
        {t("app.loadingWorkspace")}
      </div>
    );
  }

  if (!user) {
    if (pathname !== "/login") {
      router.replace("/login");
    }
    return (
      <div className="min-h-screen grid place-items-center text-muted-foreground">
        {t("app.redirectingToLogin")}
      </div>
    );
  }

  return (
    <div className="grid min-h-screen grid-cols-[280px_1fr] max-lg:grid-cols-1">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-primary focus:text-primary-foreground focus:px-4 focus:py-2 focus:rounded-md focus:m-2"
      >
        Skip to main content
      </a>
      {/* Sidebar */}
      <aside aria-label="Main navigation" className="bg-sidebar text-sidebar-foreground flex flex-col gap-4 p-5 sticky top-0 h-screen max-lg:relative max-lg:h-auto">
        <div className="flex items-center gap-3 border-b border-sidebar-border pb-4">
          <span className="w-9 h-9 rounded-lg grid place-items-center bg-white/12 text-lg">💧</span>
          <div>
            <strong className="block leading-tight">{APP_NAME}</strong>
            <span className="text-xs text-purple-300">{t("app.operationsConsole")}</span>
          </div>
        </div>

        <nav aria-label="Module navigation" className="flex flex-col gap-1">
          {filteredNavItems.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm transition-colors",
                  active
                    ? "bg-sidebar-primary text-sidebar-primary-foreground font-semibold"
                    : "text-sidebar-accent-foreground hover:bg-sidebar-accent",
                )}
              >
                <span>{item.icon}</span>
                <span>{t(`nav.${item.label}`, undefined, item.label)}</span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto border-t border-sidebar-border pt-3 space-y-2">
          <div>
            <strong className="text-sm block">{user.fullName}</strong>
            <span className="text-xs text-purple-300">{user.roles.join(", ")}</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="text-sidebar-accent-foreground hover:bg-sidebar-accent w-full justify-start"
            onClick={async () => {
              await logout();
              router.replace("/login");
            }}
          >
            <LogOut className="h-4 w-4 mr-2" />
            {t("app.logout")}
          </Button>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex flex-col min-w-0">
        <header className="bg-card border-b border-border px-5 py-3 flex items-center justify-between gap-4">
          <QuickSearch />
          <div className="flex items-center gap-3 text-sm text-muted-foreground">
            <LanguageSwitcher />
            <span>{user.email}</span>
          </div>
        </header>
        <main id="main-content" className="p-5 max-sm:p-3">{children}</main>
      </div>
    </div>
  );
}
