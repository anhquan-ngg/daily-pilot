import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getAppContext } from "@/lib/auth/context";
import { DEFAULT_TIMEZONE } from "@/lib/utils/dates";
import { PreferencesForm } from "@/modules/profile/components/preferences-form";
import { SUPPORTED_TIMEZONES } from "@/modules/profile/schemas/preferences";
import { CategoryManager } from "@/modules/transaction/components/category-manager";
import { listCategories } from "@/modules/transaction/services/transaction-service";

export default async function SettingsPage({ params }: PageProps<"/[locale]/settings">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  const { client, profile, preferences, user } = await getAppContext(locale);
  const categories = await listCategories(client, { includeArchived: true });
  const timezones = SUPPORTED_TIMEZONES.includes(DEFAULT_TIMEZONE)
    ? SUPPORTED_TIMEZONES
    : [DEFAULT_TIMEZONE, ...SUPPORTED_TIMEZONES];

  return (
    <>
      <PageHeader title={t("settings.title")} />
      <div className="grid grid-cols-1 items-start gap-6 @min-[54rem]/main:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("settings.preferences")}</CardTitle>
          </CardHeader>
          <CardContent>
            <PreferencesForm
              preferences={preferences}
              displayName={profile?.display_name ?? ""}
              email={profile?.email ?? user.email ?? ""}
              timezones={timezones}
            />
          </CardContent>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{t("categories.title")}</CardTitle>
              <CardDescription>{t("categories.subtitle")}</CardDescription>
            </CardHeader>
            <CardContent>
              <CategoryManager categories={categories} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("settings.data")}</CardTitle>
              <CardDescription>{t("settings.dataBody")}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Button asChild variant="outline">
                <a href="/api/v1/export" download>
                  {t("settings.exportJson")}
                </a>
              </Button>
              <Button asChild variant="outline">
                <a href="/api/v1/transactions/export" download>
                  {t("settings.exportCsv")}
                </a>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
