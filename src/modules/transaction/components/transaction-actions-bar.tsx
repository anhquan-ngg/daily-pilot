"use client";

import { ArrowLeftRight, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { FormDialog } from "@/components/shared/form-dialog";
import { Button } from "@/components/ui/button";
import type { CategoryRow, WalletRow } from "@/types/database";
import { TransactionForm, TransferForm } from "./transaction-forms";

export function TransactionActionsBar({
  wallets,
  categories,
  today,
}: {
  wallets: Pick<WalletRow, "id" | "name">[];
  categories: Pick<CategoryRow, "id" | "name" | "kind" | "system_key">[];
  today: string;
}) {
  const t = useTranslations("transactions");
  return (
    <>
      <FormDialog
        trigger={
          <Button>
            <Plus className="size-4" />
            {t("new")}
          </Button>
        }
        title={t("new")}
      >
        {<TransactionForm wallets={wallets} categories={categories} today={today} />}
      </FormDialog>
      <FormDialog
        trigger={
          <Button variant="outline">
            <ArrowLeftRight className="size-4" />
            {t("newTransfer")}
          </Button>
        }
        title={t("newTransfer")}
      >
        {<TransferForm wallets={wallets} today={today} />}
      </FormDialog>
    </>
  );
}
