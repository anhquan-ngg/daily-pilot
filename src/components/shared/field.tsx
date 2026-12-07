"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Label } from "@/components/ui/label";
import { useFieldErrors } from "./action-form";

export function Field({
  name,
  label,
  hint,
  children,
}: {
  name: string;
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  const t = useTranslations("validation");
  const errors = useFieldErrors(name);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      {errors.map((message) => (
        <p key={message} role="alert" className="text-xs text-destructive">
          {t.has(message) ? t(message) : t("generic")}
        </p>
      ))}
    </div>
  );
}
