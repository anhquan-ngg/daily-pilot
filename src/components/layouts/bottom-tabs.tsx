"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { MOBILE_TABS } from "./nav-items";
import { isActive } from "./sidebar";

export function BottomTabs() {
  const t = useTranslations("nav");
  const pathname = usePathname();
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      {MOBILE_TABS.map(({ href, labelKey, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px]",
              active ? "text-primary" : "text-muted-foreground",
            )}
          >
            <span className={cn("grid h-7 w-11 place-items-center rounded-full", active && "bg-sidebar-accent")}>
              <Icon aria-hidden className="size-4" />
            </span>
            <span className="max-w-full truncate px-1">{t(labelKey)}</span>
          </Link>
        );
      })}
    </nav>
  );
}
