import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { BottomTabs } from "@/components/layouts/bottom-tabs";
import { DesktopSidebar } from "@/components/layouts/sidebar";
import { Topbar } from "@/components/layouts/topbar";
import { getAppContext } from "@/lib/auth/context";
import { todayIn } from "@/lib/utils/dates";
import { listDebtWalletIds } from "@/modules/debt/services/debt-service";
import { getNotifications, type NotificationsResult } from "@/modules/profile/services/notification-service";
import { listWallets } from "@/modules/wallet/services/wallet-service";
import { listCategories } from "@/modules/transaction/services/transaction-service";

async function Shell({ locale, children }: { locale: string; children: ReactNode }) {
  const { user, client, profile, preferences } = await getAppContext(locale);
  const today = todayIn(preferences.timezone);
  const [wallets, categories, notifications, t, debtWalletIds] = await Promise.all([
    listWallets(client),
    listCategories(client),
    getNotifications(client, today, preferences.timezone).catch((): NotificationsResult => ({
      items: [],
      hasError: true,
    })),
    getTranslations({ locale, namespace: "common" }),
    listDebtWalletIds(client),
  ]);
  const quickAdd = {
    wallets: wallets.filter(({ id }) => !debtWalletIds.includes(id)).map(({ id, name }) => ({ id, name })),
    categories: categories.map(({ id, name, kind, system_key }) => ({ id, name, kind, system_key })),
    today,
  };
  return (
    <div className="flex min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2"
      >
        {t("skipToContent")}
      </a>
      <DesktopSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          user={{
            name: profile?.display_name ?? "",
            email: profile?.email ?? user.email ?? "",
            avatarUrl: profile?.avatar_url ?? null,
          }}
          quickAdd={quickAdd}
          notifications={notifications}
        />
        <main
          id="main"
          className="@container/main mx-auto w-full max-w-[90rem] flex-1 space-y-6 px-4 pt-6 pb-[calc(5rem+env(safe-area-inset-bottom))] sm:space-y-8 sm:px-6 sm:pt-8 lg:pb-8 xl:px-8"
        >
          {children}
        </main>
      </div>
      <BottomTabs quickAdd={quickAdd} />
    </div>
  );
}

export default async function DashboardLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <Suspense fallback={<div className="min-h-dvh" aria-busy="true" />}>
      <Shell locale={locale}>{children}</Shell>
    </Suspense>
  );
}
