"use client";

import { AlertCircle, Bell, CalendarDays, CheckSquare, Timer } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Link } from "@/i18n/navigation";
import type { AppNotification, NotificationsResult } from "@/modules/profile/services/notification-service";

const ICONS: Record<AppNotification["kind"], typeof Bell> = {
  overdue_tasks: AlertCircle,
  due_today_tasks: CheckSquare,
  today_events: CalendarDays,
  running_timer: Timer,
  debt_due_soon: CalendarDays,
  debt_overdue: AlertCircle,
};

export function NotificationMenu({ notifications }: { notifications: NotificationsResult }) {
  const t = useTranslations("nav");
  const { items, hasError } = notifications;
  const total = items.length;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t("notifications")} className="relative bg-card">
          <Bell className="size-4" />
          {total > 0 ? (
            <span className="absolute top-1.5 right-1.5 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
              {total}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel>{t("notifications")}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {total === 0 && !hasError ? (
          <p className="px-3 py-2 text-sm text-muted-foreground">{t("noNotifications")}</p>
        ) : (
          items.map((item) => {
            const Icon = ICONS[item.kind];
            return (
              <DropdownMenuItem key={item.id} asChild>
                <Link href={item.href}>
                  <Icon
                    aria-hidden
                    className={item.kind === "overdue_tasks" ? "size-4 text-destructive" : "size-4 text-brand-ink"}
                  />
                  <span>{t(`notificationItems.${item.kind}`, { count: item.count })}</span>
                </Link>
              </DropdownMenuItem>
            );
          })
        )}
        {hasError ? (
          <p role="alert" className="px-3 py-2 text-sm text-destructive">
            {t("notificationsError")}
          </p>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
