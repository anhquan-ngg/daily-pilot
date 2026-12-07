import { Compass } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth/session";
import { GoogleSignInButton } from "@/modules/auth/components/google-sign-in-button";

async function LoginContent({ locale, errorParam, next }: { locale: string; errorParam?: string; next?: string }) {
  const user = await getCurrentUser();
  if (user) redirect(`/${locale}`);
  const t = await getTranslations({ locale, namespace: "auth" });
  return (
    <CardContent className="space-y-4">
      {errorParam ? (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {t("error")}
        </p>
      ) : null}
      <GoogleSignInButton next={next} label={t("google")} />
      <p className="text-center text-xs text-muted-foreground">{t("privateNotice")}</p>
    </CardContent>
  );
}

export default async function LoginPage({ params, searchParams }: PageProps<"/[locale]/login">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "auth" });
  const errorParam = typeof sp.error === "string" ? sp.error : undefined;
  const next = typeof sp.next === "string" ? sp.next : undefined;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center text-center">
          <Compass aria-hidden className="size-10 text-primary" />
          <h1 className="font-heading text-xl leading-snug font-medium">{t("title")}</h1>
          <CardDescription>{t("subtitle")}</CardDescription>
        </CardHeader>
        <Suspense fallback={<CardContent className="h-24" />}>
          <LoginContent locale={locale} errorParam={errorParam} next={next} />
        </Suspense>
      </Card>
    </main>
  );
}
