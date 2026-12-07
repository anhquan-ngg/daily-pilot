"use client";

import { ArrowRight, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { safeRedirectPath } from "@/lib/auth/redirect";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

export function GoogleSignInButton({ label, next }: { label: string; next?: string }) {
  const t = useTranslations("auth");
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signIn() {
    setLoading(true);
    setFailed(false);
    const target = safeRedirectPath(next, "/");
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(target)}`;
    const { error } = await createSupabaseBrowserClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo },
    });
    if (error) {
      setFailed(true);
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button
        type="button"
        className="h-11 w-full gap-2 rounded-full px-5"
        size="lg"
        onClick={signIn}
        disabled={loading}
        aria-busy={loading}
      >
        {label}
        {loading ? <LoaderCircle aria-hidden className="motion-safe:animate-spin" /> : <ArrowRight aria-hidden />}
      </Button>
      {failed ? (
        <p role="alert" className="text-center text-sm text-destructive">
          {t("error")}
        </p>
      ) : null}
    </div>
  );
}
