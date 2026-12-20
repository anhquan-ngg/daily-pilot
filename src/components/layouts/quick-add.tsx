"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { QuickTaskForm } from "@/modules/task/components/task-forms";
import { TransactionForm } from "@/modules/transaction/components/transaction-forms";
import type { CategoryRow, WalletRow } from "@/types/database";

export type QuickAddData = {
  wallets: Pick<WalletRow, "id" | "name">[];
  categories: Pick<CategoryRow, "id" | "name" | "kind" | "system_key">[];
  today: string;
};

export function QuickAdd({
  wallets,
  categories,
  today,
  mobile = false,
}: QuickAddData & { mobile?: boolean }) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          className={mobile ? "relative -mt-4 size-14 self-center justify-self-center ring-4 ring-card focus-visible:ring-2" : undefined}
          aria-label={t("nav.quickAdd")}
        >
          <Plus className={mobile ? "size-6" : "size-4"} />
          {mobile ? null : <span>{t("nav.quickAdd")}</span>}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("quickAdd.title")}</DialogTitle>
          <DialogDescription className="sr-only">{t("quickAdd.title")}</DialogDescription>
        </DialogHeader>
        <Tabs defaultValue="transaction">
          <TabsList className="w-full">
            <TabsTrigger value="transaction">{t("quickAdd.transaction")}</TabsTrigger>
            <TabsTrigger value="task">{t("quickAdd.task")}</TabsTrigger>
          </TabsList>
          <TabsContent value="transaction" className="pt-3">
            <TransactionForm wallets={wallets} categories={categories} today={today} onDone={close} />
          </TabsContent>
          <TabsContent value="task" className="pt-3">
            <QuickTaskForm onDone={close} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
