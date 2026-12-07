import { setRequestLocale } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { BottomTabs } from "@/components/layouts/bottom-tabs";
import { DesktopSidebar } from "@/components/layouts/sidebar";
import { Topbar } from "@/components/layouts/topbar";
import { getAppContext } from "@/lib/auth/context";
import { todayIn } from "@/lib/utils/dates";
import { listWallets } from "@/modules/wallet/services/wallet-service";
import { listCategories } from "@/modules/transaction/services/transaction-service";

async function Shell({ locale, children }: { locale: string; children: ReactNode }) {
  const { user, client, profile, preferences } = await getAppContext(locale);
  const [wallets, categories] = await Promise.all([listWallets(client), listCategories(client)]);
  const today = todayIn(preferences.timezone);
  return (
    <div className="flex min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <DesktopSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          user={{
            name: profile?.display_name ?? "",
            email: profile?.email ?? user.email ?? "",
            avatarUrl: profile?.avatar_url ?? null,
          }}
          wallets={wallets.map(({ id, name }) => ({ id, name }))}
          categories={categories.map(({ id, name, kind, system_key }) => ({ id, name, kind, system_key }))}
          today={today}
        />
        <main id="main" className="flex-1 space-y-6 p-4 pb-24 sm:p-6 md:pb-6">
          {children}
        </main>
      </div>
      <BottomTabs />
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
