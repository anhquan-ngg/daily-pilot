"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("errors");
  const tc = useTranslations("common");
  return (
    <div role="alert" className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
      <h1 className="text-xl font-semibold">{t("pageTitle")}</h1>
      <p className="text-sm text-muted-foreground">{t("unknown")}</p>
      {error.digest ? <p className="text-xs text-muted-foreground">ref: {error.digest}</p> : null}
      <Button onClick={reset}>{tc("retry")}</Button>
    </div>
  );
}
