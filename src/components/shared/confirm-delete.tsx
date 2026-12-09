"use client";

import { startTransition, useActionState, useState, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/validation/result";

type State = ActionResult | null;

export function ConfirmAction({
  action,
  fields,
  title,
  body,
  confirmLabel,
  trigger,
  successMessage,
  destructive = true,
  onSuccess,
}: {
  action: (prev: State, formData: FormData) => Promise<State>;
  fields: Record<string, string>;
  title: string;
  body: string;
  confirmLabel: string;
  trigger: ReactNode;
  successMessage?: string;
  destructive?: boolean;
  onSuccess?: () => void;
}) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const [state, runAction, pending] = useActionState<State, FormData>(async (prev, formData) => {
    const result = await action(prev, formData);
    if (result?.ok) {
      toast.success(successMessage ?? t("common.deleted"));
      setOpen(false);
      onSuccess?.();
    }
    return result;
  }, null);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => runAction(formData));
  };

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{body}</AlertDialogDescription>
        </AlertDialogHeader>
        {state && !state.ok ? (
          <p role="alert" className="text-sm text-destructive">
            {t(`errors.${state.code}`)}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
          <form onSubmit={onSubmit}>
            {Object.entries(fields).map(([name, value]) => (
              <input key={name} type="hidden" name={name} value={value} />
            ))}
            <Button type="submit" variant={destructive ? "destructive" : "default"} disabled={pending}>
              {pending ? t("common.loading") : confirmLabel}
            </Button>
          </form>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
