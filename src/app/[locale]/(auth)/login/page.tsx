import { Compass } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LocaleSwitcher } from "@/components/layouts/locale-switcher";
import { ThemeSwitcher } from "@/components/layouts/theme-switcher";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth/session";
import { GoogleSignInButton } from "@/modules/auth/components/google-sign-in-button";

async function LoginContent({ locale, errorParam, next }: { locale: string; errorParam?: string; next?: string }) {
  const user = await getCurrentUser();
  if (user) redirect(`/${locale}`);
  const t = await getTranslations({ locale, namespace: "auth" });
  return (
    <CardContent className="space-y-4 px-5 sm:px-8">
      {errorParam ? (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {t("error")}
        </p>
      ) : null}
      <GoogleSignInButton next={next} label={t("google")} />
      <p className="border-t pt-4 text-center text-xs leading-relaxed text-muted-foreground">{t("privateNotice")}</p>
    </CardContent>
  );
}

export default async function LoginPage({ params, searchParams }: PageProps<"/[locale]/login">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const [t, common] = await Promise.all([
    getTranslations({ locale, namespace: "auth" }),
    getTranslations({ locale, namespace: "common" }),
  ]);
  const errorParam = typeof sp.error === "string" ? sp.error : undefined;
  const next = typeof sp.next === "string" ? sp.next : undefined;

  return (
    <div className="auth-page grid min-h-dvh grid-rows-[auto_1fr]">
      <header className="flex justify-end gap-2 px-4 py-4 sm:px-8">
        <LocaleSwitcher loginSearch={{ next, error: errorParam }} />
        <ThemeSwitcher />
      </header>
      <main className="grid place-items-center px-4 pt-6 pb-16 sm:pb-24">
        <div className="auth-panel w-full max-w-md space-y-6">
          <div className="flex items-center justify-center gap-3 text-primary">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-action text-action-foreground shadow-panel sm:size-12">
              <Compass aria-hidden className="size-6" />
            </span>
            <span className="font-heading text-3xl font-bold tracking-tight uppercase sm:text-4xl">
              {common("appName")}
            </span>
          </div>
          <Card className="gap-6 border py-6 shadow-auth ring-0 sm:py-8">
            <CardHeader className="gap-2 px-5 sm:px-8">
              <h1 className="font-heading text-2xl leading-tight font-semibold tracking-tight">{t("title")}</h1>
              <CardDescription className="leading-relaxed">{t("subtitle")}</CardDescription>
            </CardHeader>
            <Suspense
              fallback={
                <CardContent className="h-24 px-5 sm:px-8">
                  <Skeleton className="h-11 w-full rounded-full" />
                </CardContent>
              }
            >
              <LoginContent locale={locale} errorParam={errorParam} next={next} />
            </Suspense>
          </Card>
        </div>
      </main>
    </div>
  );
}
