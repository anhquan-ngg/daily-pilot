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
    <nav aria-label="Main" className="flex-1 space-y-4 overflow-y-auto p-2">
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
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  collapsed && "justify-center px-0",
                  active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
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
    <div className={cn("flex h-14 items-center gap-2 px-4", collapsed && "justify-center px-0")}>
      <Compass aria-hidden className="size-6 text-primary" />
      {!collapsed ? (
        <div className="leading-tight">
          <p className="text-sm font-semibold">{t("appName")}</p>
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
        "hidden shrink-0 flex-col border-r bg-sidebar transition-[width] md:flex",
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
