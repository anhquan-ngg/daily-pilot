import type { NotificationsResult } from "@/modules/profile/services/notification-service";
import type { CategoryRow, WalletRow } from "@/types/database";
import { LocaleSwitcher } from "./locale-switcher";
import { MobileNav } from "./mobile-nav";
import { NotificationMenu } from "./notification-menu";
import { QuickAdd } from "./quick-add";
import { ThemeSwitcher } from "./theme-switcher";
import { UserMenu } from "./user-menu";

export function Topbar({
  user,
  wallets,
  categories,
  today,
  notifications,
}: {
  user: { name: string; email: string; avatarUrl: string | null };
  wallets: Pick<WalletRow, "id" | "name">[];
  categories: Pick<CategoryRow, "id" | "name" | "kind" | "system_key">[];
  today: string;
  notifications: NotificationsResult;
}) {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b bg-card/95 px-3 shadow-panel backdrop-blur sm:px-6">
      <MobileNav />
      <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
        <QuickAdd wallets={wallets} categories={categories} today={today} />
        <NotificationMenu notifications={notifications} />
        <LocaleSwitcher />
        <ThemeSwitcher />
        <UserMenu {...user} />
      </div>
    </header>
  );
}
