"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { NativeSelect } from "@/components/shared/native-select";
import { Label } from "@/components/ui/label";
import { usePathname, useRouter } from "@/i18n/navigation";
import { WALLET_TYPES } from "@/modules/wallet/schemas/wallet";

export function WalletTypeFilter({ type, archived }: { type?: string; archived: boolean }) {
  const t = useTranslations();
  const router = useRouter();
  const pathname = usePathname();
  const [, startTransition] = useTransition();

  const onChange = (value: string) => {
    const query: Record<string, string> = {};
    if (archived) query.archived = "1";
    if (value) query.type = value;
    startTransition(() => router.replace({ pathname, query }));
  };

  return (
    <div className="w-full space-y-1.5 sm:w-64">
      <Label htmlFor="f-wallet-type">{t("common.type")}</Label>
      <NativeSelect
        id="f-wallet-type"
        value={type ?? ""}
        onChange={(event) => onChange(event.target.value)}
        aria-label={t("common.type")}
      >
        <option value="">{t("common.all")}</option>
        {WALLET_TYPES.map((value) => (
          <option key={value} value={value}>
            {t(`wallets.types.${value}`)}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}
