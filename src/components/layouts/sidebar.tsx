"use client";

import { Compass, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { NAV_GROUPS } from "./nav-items";

const STORAGE_KEY = "dailypilot.sidebar";
const listeners = new Set<() => void>();

function subscribeSidebar(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const readCollapsed = () => localStorage.getItem(STORAGE_KEY) === "collapsed";

export function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function SidebarNav({ collapsed = false, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex-1 space-y-5 overflow-y-auto px-2 py-4">
      {NAV_GROUPS.map((group, index) => (
        <div key={group.titleKey ?? index} className="space-y-1">
          {group.titleKey && !collapsed ? (
            <p className="px-3 pb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {t(group.titleKey)}
            </p>
          ) : null}
          {group.items.map(({ href, labelKey, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                onClick={onNavigate}
                title={collapsed ? t(labelKey) : undefined}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
                  collapsed && "justify-center px-0",
                  active
                    ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-sidebar-foreground",
                )}
              >
                <Icon aria-hidden className="size-4 shrink-0" />
                <span className={cn(collapsed && "sr-only")}>{t(labelKey)}</span>
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function Brand({ collapsed = false }: { collapsed?: boolean }) {
  const t = useTranslations("common");
  return (
    <div
      className={cn(
        "flex h-16 shrink-0 items-center gap-3 border-b border-sidebar-border px-4",
        collapsed && "justify-center px-0",
      )}
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
        <Compass aria-hidden className="size-5" />
      </span>
      {!collapsed ? (
        <div className="leading-tight">
          <p className="font-heading text-sm font-bold tracking-wide uppercase">{t("appName")}</p>
          <p className="text-[11px] text-muted-foreground">{t("tagline")}</p>
        </div>
      ) : (
        <span className="sr-only">{t("appName")}</span>
      )}
    </div>
  );
}

export function DesktopSidebar() {
  const t = useTranslations("nav");
  const collapsed = useSyncExternalStore(subscribeSidebar, readCollapsed, () => false);

  const toggle = () => {
    localStorage.setItem(STORAGE_KEY, collapsed ? "expanded" : "collapsed");
    listeners.forEach((listener) => listener());
  };

  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-dvh shrink-0 flex-col self-start border-r border-sidebar-border bg-sidebar text-sidebar-foreground motion-safe:transition-[width] md:flex",
        collapsed ? "w-16" : "w-60",
      )}
    >
      <Brand collapsed={collapsed} />
      <SidebarNav collapsed={collapsed} />
      <button
        type="button"
        onClick={toggle}
        aria-label={collapsed ? t("expand") : t("collapse")}
        className="m-2 flex items-center justify-center gap-2 rounded-lg p-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
        {!collapsed ? <span>{t("collapse")}</span> : null}
      </button>
    </aside>
  );
}
