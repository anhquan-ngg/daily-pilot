"use client";

import {
  createContext,
  startTransition,
  useActionState,
  useContext,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useDialogClose } from "./form-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@/lib/validation/result";

type FormState = ActionResult | null;
type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

const FormStateContext = createContext<FormState>(null);

export function useFieldErrors(name: string): string[] {
  const state = useContext(FormStateContext);
  return state && !state.ok ? (state.fieldErrors?.[name] ?? []) : [];
}

type ActionFormProps = {
  action: Action;
  children: ReactNode;
  submitLabel: string;
  onSuccess?: () => void;
  /** Adds an idempotency key that is renewed after each successful submit, so retries never double-post. */
  idempotent?: boolean;
  className?: string;
  successMessage?: string;
  submitVariant?: "default" | "destructive";
  submitDisabled?: boolean;
};

export function ActionForm({
  action,
  children,
  submitLabel,
  onSuccess,
  idempotent,
  className,
  successMessage,
  submitVariant = "default",
  submitDisabled = false,
}: ActionFormProps) {
  const t = useTranslations();
  const formRef = useRef<HTMLFormElement>(null);
  const closeDialog = useDialogClose();
  const [key, setKey] = useState(() => crypto.randomUUID());

  const [state, runAction, pending] = useActionState<FormState, FormData>(async (prev, formData) => {
    const result = await action(prev, formData);
    if (result?.ok) {
      toast.success(successMessage ?? t("common.saved"));
      if (idempotent) setKey(crypto.randomUUID());
      formRef.current?.reset();
      onSuccess?.();
      closeDialog?.();
    }
    return result;
  }, null);

  // Submitting through startTransition (instead of <form action>) stops React 19 from
  // clearing the fields when the server returns a validation error.
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || submitDisabled) return;
    const formData = new FormData(event.currentTarget);
    startTransition(() => runAction(formData));
  };

  const topError = state && !state.ok ? state.code : null;

  return (
    <FormStateContext.Provider value={state}>
      <form ref={formRef} onSubmit={onSubmit} className={cn("space-y-4", className)}>
        {idempotent ? <input type="hidden" name="idempotencyKey" value={key} /> : null}
        {children}
        {topError ? (
          <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {t(`errors.${topError}`)}
          </p>
        ) : null}
        <Button type="submit" disabled={pending || submitDisabled} variant={submitVariant} className="w-full sm:w-auto">
          {pending ? t("common.loading") : submitLabel}
        </Button>
      </form>
    </FormStateContext.Provider>
  );
}
