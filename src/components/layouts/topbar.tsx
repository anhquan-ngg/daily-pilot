import type { NotificationsResult } from "@/modules/profile/services/notification-service";
import { LocaleSwitcher } from "./locale-switcher";
import { MobileNav } from "./mobile-nav";
import { NotificationMenu } from "./notification-menu";
import { QuickAdd, type QuickAddData } from "./quick-add";
import { ThemeSwitcher } from "./theme-switcher";
import { UserMenu } from "./user-menu";

export function Topbar({
  user,
  quickAdd,
  notifications,
}: {
  user: { name: string; email: string; avatarUrl: string | null };
  quickAdd: QuickAddData;
  notifications: NotificationsResult;
}) {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-2 bg-background px-4 sm:px-6">
      <MobileNav />
      <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
        <div className="hidden lg:block">
          <QuickAdd {...quickAdd} />
        </div>
        <NotificationMenu notifications={notifications} />
        <LocaleSwitcher />
        <ThemeSwitcher />
        <UserMenu {...user} />
      </div>
    </header>
  );
}
