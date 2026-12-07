import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getAppContext } from "@/lib/auth/context";
import { DEFAULT_TIMEZONE } from "@/lib/utils/dates";
import { PreferencesForm } from "@/modules/profile/components/preferences-form";
import { SUPPORTED_TIMEZONES } from "@/modules/profile/schemas/preferences";

export default async function SettingsPage({ params }: PageProps<"/[locale]/settings">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("settings");
  const { profile, preferences, user } = await getAppContext(locale);
  const timezones = SUPPORTED_TIMEZONES.includes(DEFAULT_TIMEZONE)
    ? SUPPORTED_TIMEZONES
    : [DEFAULT_TIMEZONE, ...SUPPORTED_TIMEZONES];

  return (
    <>
      <PageHeader title={t("title")} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("preferences")}</CardTitle>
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
        <Card>
          <CardHeader>
            <CardTitle>{t("data")}</CardTitle>
            <CardDescription>{t("dataBody")}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <a href="/api/v1/export" download>
                {t("exportJson")}
              </a>
            </Button>
            <Button asChild variant="outline">
              <a href="/api/v1/transactions/export" download>
                {t("exportCsv")}
              </a>
            </Button>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
