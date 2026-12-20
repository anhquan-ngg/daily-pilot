"use client";

import { Fragment } from "react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { MOBILE_TABS } from "./nav-items";
import { QuickAdd, type QuickAddData } from "./quick-add";
import { isActive } from "./sidebar";

export function BottomTabs({ quickAdd }: { quickAdd: QuickAddData }) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-[repeat(2,minmax(0,1fr))_4rem_repeat(2,minmax(0,1fr))] rounded-t-card border-t bg-card pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      {MOBILE_TABS.map(({ href, labelKey, icon: Icon }, index) => {
        const active = isActive(pathname, href);
        return (
          <Fragment key={href}>
            {index === 2 ? <QuickAdd {...quickAdd} mobile /> : null}
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex min-h-14 flex-col items-center justify-center gap-1 text-xs focus-visible:z-10 focus-visible:-outline-offset-2",
                active ? "font-semibold text-foreground" : "text-muted-foreground",
              )}
            >
              <Icon aria-hidden className="size-4" strokeWidth={active ? 2.75 : 1.75} />
              <span className="line-clamp-2 max-w-full px-0.5 text-center text-[11px] leading-tight sm:text-xs">{t(labelKey)}</span>
            </Link>
          </Fragment>
        );
      })}
    </nav>
  );
}
