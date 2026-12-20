import { getTranslations } from "next-intl/server";
import { NativeSelect } from "@/components/shared/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link } from "@/i18n/navigation";
import type { CategoryRow, WalletRow } from "@/types/database";
import type { TransactionFilters } from "../schemas/transaction";

export async function TransactionFiltersForm({
  filters,
  wallets,
  categories,
}: {
  filters: TransactionFilters;
  wallets: Pick<WalletRow, "id" | "name">[];
  categories: Pick<CategoryRow, "id" | "name" | "kind" | "system_key">[];
}) {
  const t = await getTranslations();
  const categoryText = (c: { name: string; system_key: string | null }) =>
    c.system_key && t.has(`transactions.categories.${c.system_key}`)
      ? t(`transactions.categories.${c.system_key}`)
      : c.name;

  return (
    <form method="get" className="grid grid-cols-1 gap-4 rounded-card border bg-card p-4 @min-[30rem]/main:grid-cols-2 @min-[48rem]/main:grid-cols-4">
      <div className="min-w-0 space-y-1.5">
        <Label htmlFor="f-q">{t("transactions.keyword")}</Label>
        <Input className="h-10 md:h-9" id="f-q" name="q" defaultValue={filters.q} maxLength={100} />
      </div>
      <div className="min-w-0 space-y-1.5">
        <Label htmlFor="f-from">{t("common.from")}</Label>
        <Input className="h-10 md:h-9" id="f-from" name="from" type="date" defaultValue={filters.from} />
      </div>
      <div className="min-w-0 space-y-1.5">
        <Label htmlFor="f-to">{t("common.to")}</Label>
        <Input className="h-10 md:h-9" id="f-to" name="to" type="date" defaultValue={filters.to} />
      </div>
      <div className="min-w-0 space-y-1.5">
        <Label htmlFor="f-type">{t("common.type")}</Label>
        <NativeSelect id="f-type" name="type" defaultValue={filters.type ?? ""}>
          <option value="">{t("common.all")}</option>
          {(["income", "expense", "transfer"] as const).map((value) => (
            <option key={value} value={value}>
              {t(`transactions.types.${value}`)}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="min-w-0 space-y-1.5">
        <Label htmlFor="f-walletId">{t("transactions.wallet")}</Label>
        <NativeSelect id="f-walletId" name="walletId" defaultValue={filters.walletId ?? ""}>
          <option value="">{t("common.all")}</option>
          {wallets.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="min-w-0 space-y-1.5">
        <Label htmlFor="f-categoryId">{t("transactions.category")}</Label>
        <NativeSelect id="f-categoryId" name="categoryId" defaultValue={filters.categoryId ?? ""}>
          <option value="">{t("common.all")}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {categoryText(c)}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="min-w-0 space-y-1.5">
        <Label htmlFor="f-minAmount">{t("transactions.minAmount")}</Label>
        <Input
          className="h-10 md:h-9"
          id="f-minAmount"
          name="minAmount"
          inputMode="numeric"
          pattern="[0-9]*"
          defaultValue={filters.minAmount}
        />
      </div>
      <div className="min-w-0 space-y-1.5">
        <Label htmlFor="f-maxAmount">{t("transactions.maxAmount")}</Label>
        <Input
          className="h-10 md:h-9"
          id="f-maxAmount"
          name="maxAmount"
          inputMode="numeric"
          pattern="[0-9]*"
          defaultValue={filters.maxAmount}
        />
      </div>
      <div className="flex items-center gap-2 col-span-full">
        <Button type="submit">{t("common.filter")}</Button>
        <Button asChild variant="ghost">
          <Link href="/transactions">{t("common.reset")}</Link>
        </Button>
      </div>
    </form>
  );
}
