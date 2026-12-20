import { Receipt } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { getAppContext } from "@/lib/auth/context";
import { todayIn } from "@/lib/utils/dates";
import { listDebtWalletIds } from "@/modules/debt/services/debt-service";
import { TransactionActionsBar } from "@/modules/transaction/components/transaction-actions-bar";
import { CategoryManagerDialog } from "@/modules/transaction/components/category-manager";
import { TransactionFiltersForm } from "@/modules/transaction/components/transaction-filters";
import { TransactionList } from "@/modules/transaction/components/transaction-list";
import { transactionFilterSchema } from "@/modules/transaction/schemas/transaction";
import { listCategories, listTransactions } from "@/modules/transaction/services/transaction-service";
import { listWallets } from "@/modules/wallet/services/wallet-service";

function firstValues(sp: Record<string, string | string[] | undefined>) {
  return Object.fromEntries(
    Object.entries(sp)
      .map(([key, value]) => [key, Array.isArray(value) ? value[0] : value] as const)
      .filter(([, value]) => value !== undefined && value !== ""),
  );
}

export default async function TransactionsPage({ params, searchParams }: PageProps<"/[locale]/transactions">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  const parsed = transactionFilterSchema.safeParse(firstValues(await searchParams));
  const filters = parsed.success ? parsed.data : transactionFilterSchema.parse({});

  const { client, preferences } = await getAppContext(locale);
  const [wallets, categories, result, debtWalletIds] = await Promise.all([
    listWallets(client, { includeArchived: true }),
    listCategories(client, { includeArchived: true }),
    listTransactions(client, filters),
    listDebtWalletIds(client),
  ]);
  const activeWallets = wallets.filter((w) => !w.archived_at);
  const activeCategories = categories.filter((c) => !c.archived_at);
  const today = todayIn(preferences.timezone);

  const query = (page: number) => ({ ...filterParams(filters), page: String(page) });

  return (
    <>
      <PageHeader
        title={t("transactions.title")}
        actions={
          <>
            <CategoryManagerDialog categories={categories} />
            <Button asChild variant="outline">
              <a href={`/api/v1/transactions/export?${new URLSearchParams(filterParams(filters))}`}>
                {t("transactions.exportCsv")}
              </a>
            </Button>
            <TransactionActionsBar
              wallets={activeWallets.filter((w) => !debtWalletIds.includes(w.id))}
              categories={activeCategories}
              today={today}
            />
          </>
        }
      />
      <TransactionFiltersForm filters={filters} wallets={wallets} categories={categories} />
      {result.items.length === 0 ? (
        <EmptyState icon={Receipt} message={t("transactions.empty")} />
      ) : (
        <>
          <TransactionList
            items={result.items}
            currency={preferences.currency}
            wallets={wallets}
            debtWalletIds={debtWalletIds}
            categories={categories}
            today={today}
          />
          <nav className="flex items-center justify-between" aria-label="Pagination">
            <Button asChild variant="outline" size="sm" disabled={result.page <= 1}>
              <Link
                href={{ pathname: "/transactions", query: query(Math.max(1, result.page - 1)) }}
                aria-disabled={result.page <= 1}
              >
                {t("common.previous")}
              </Link>
            </Button>
            <span className="text-sm text-muted-foreground">
              {t("common.pageOf", { page: result.page, count: result.pageCount })}
            </span>
            <Button asChild variant="outline" size="sm" disabled={result.page >= result.pageCount}>
              <Link
                href={{ pathname: "/transactions", query: query(Math.min(result.pageCount, result.page + 1)) }}
                aria-disabled={result.page >= result.pageCount}
              >
                {t("common.next")}
              </Link>
            </Button>
          </nav>
        </>
      )}
    </>
  );
}

// Active filters as string params (without the page), for building links and the export URL.
function filterParams(filters: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(filters)
      .filter(([key, value]) => key !== "page" && value !== undefined && value !== "")
      .map(([key, value]) => [key, String(value)]),
  );
}
