"use client";

import type { ReactNode } from "react";
import { Archive, ArchiveRestore, Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { ConfirmAction } from "@/components/shared/confirm-delete";
import { FormDialog } from "@/components/shared/form-dialog";
import { Money } from "@/components/shared/money";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { archiveWalletAction } from "../actions";
import type { WalletWithBalance } from "../services/wallet-service";
import { WalletForm } from "./wallet-form";

export function WalletCard({ wallet, interest }: { wallet: WalletWithBalance; interest?: ReactNode }) {
  const t = useTranslations();
  const archived = wallet.archived_at !== null;
  return (
    <Card className={archived ? "opacity-70" : undefined}>
      <CardContent className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden
              className="size-3 shrink-0 rounded-full"
              style={{ backgroundColor: wallet.color ?? "var(--primary)" }}
            />
            <Link
              href={{ pathname: "/transactions", query: { walletId: wallet.id } }}
              className="truncate font-medium hover:underline"
            >
              {wallet.name}
            </Link>
          </div>
          <Badge variant="secondary">{t(`wallets.types.${wallet.type}`)}</Badge>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">{t("wallets.balance")}</p>
          <Money amount={wallet.balance} currency={wallet.currency} className="block text-xl font-semibold [overflow-wrap:anywhere] sm:text-2xl" />
        </div>
        {wallet.description ? <p className="truncate text-sm text-muted-foreground">{wallet.description}</p> : null}
        {interest}
        <div className="flex flex-wrap items-center gap-1">
          <FormDialog
            trigger={
              <Button variant="ghost" size="sm">
                <Pencil className="size-3.5" />
                {t("common.edit")}
              </Button>
            }
            title={t("wallets.edit")}
          >
            {<WalletForm wallet={wallet} />}
          </FormDialog>
          <ConfirmAction
            action={archiveWalletAction}
            fields={{ id: wallet.id, archived: archived ? "false" : "true" }}
            title={archived ? t("common.restore") : t("wallets.archiveTitle")}
            body={archived ? wallet.name : t("wallets.archiveBody")}
            confirmLabel={archived ? t("common.restore") : t("common.archive")}
            successMessage={t("common.saved")}
            destructive={!archived}
            trigger={
              <Button variant="ghost" size="sm">
                {archived ? <ArchiveRestore className="size-3.5" /> : <Archive className="size-3.5" />}
                {archived ? t("common.restore") : t("common.archive")}
              </Button>
            }
          />
        </div>
      </CardContent>
    </Card>
  );
}
