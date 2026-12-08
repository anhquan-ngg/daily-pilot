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
import type { AppNotification } from "@/modules/profile/services/notification-service";

const ICONS: Record<AppNotification["kind"], typeof Bell> = {
  overdue_tasks: AlertCircle,
  due_today_tasks: CheckSquare,
  today_events: CalendarDays,
  running_timer: Timer,
};

export function NotificationMenu({ notifications = [] }: { notifications?: AppNotification[] }) {
  const t = useTranslations("nav");
  const total = notifications.length;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t("notifications")} className="relative">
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
        {total === 0 ? (
          <p className="px-3 py-2 text-sm text-muted-foreground">{t("noNotifications")}</p>
        ) : (
          notifications.map((item) => {
            const Icon = ICONS[item.kind];
            return (
              <DropdownMenuItem key={item.id} asChild>
                <Link href={item.href}>
                  <Icon
                    aria-hidden
                    className={item.kind === "overdue_tasks" ? "size-4 text-destructive" : "size-4 text-primary"}
                  />
                  <span>{t(`notificationItems.${item.kind}`, { count: item.count })}</span>
                </Link>
              </DropdownMenuItem>
            );
          })
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
