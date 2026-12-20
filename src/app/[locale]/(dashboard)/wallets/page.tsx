import { Plus, Wallet } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmptyState } from "@/components/shared/empty-state";
import { FormDialog } from "@/components/shared/form-dialog";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { getAppContext } from "@/lib/auth/context";
import { todayIn } from "@/lib/utils/dates";
import { InterestSection } from "@/modules/interest/components/interest-section";
import {
  catchUpInterest,
  listInterestPostings,
  listInterestTerms,
  previewInterest,
} from "@/modules/interest/services/interest-service";
import { isInterestEligible } from "@/modules/interest/utils/interest";
import { WalletCard } from "@/modules/wallet/components/wallet-card";
import { WalletForm } from "@/modules/wallet/components/wallet-form";
import { WalletTypeFilter } from "@/modules/wallet/components/wallet-type-filter";
import { walletFilterSchema } from "@/modules/wallet/schemas/wallet";
import { listWallets } from "@/modules/wallet/services/wallet-service";

function firstValues(sp: Record<string, string | string[] | undefined>) {
  return Object.fromEntries(
    Object.entries(sp)
      .map(([key, value]) => [key, Array.isArray(value) ? value[0] : value] as const)
      .filter(([, value]) => value !== undefined && value !== ""),
  );
}

export default async function WalletsPage({ params, searchParams }: PageProps<"/[locale]/wallets">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const parsed = walletFilterSchema.safeParse(firstValues(await searchParams));
  const filters = parsed.success ? parsed.data : walletFilterSchema.parse({});
  const showArchived = filters.archived === "1";
  const t = await getTranslations();
  const { client, preferences } = await getAppContext(locale);
  const today = todayIn(preferences.timezone);
  const fresh = await catchUpInterest(client);
  const wallets = await listWallets(client, { includeArchived: showArchived, type: filters.type });
  const interestWalletIds = wallets.filter(isInterestEligible).map((wallet) => wallet.id);
  const [termsByWallet, postingsByWallet] = await Promise.all([
    listInterestTerms(client, interestWalletIds),
    listInterestPostings(client, interestWalletIds),
  ]);
  const previews = new Map(
    await Promise.all(
      interestWalletIds
        .filter((id) => (termsByWallet.get(id)?.length ?? 0) > 0)
        .map(async (id) => [id, await previewInterest(client, id).catch(() => undefined)] as const),
    ),
  );

  const buildQuery = (overrides: { archived?: "1"; type?: string }) => {
    const query: Record<string, string> = {};
    if (overrides.archived) query.archived = overrides.archived;
    if (overrides.type) query.type = overrides.type;
    return query;
  };

  return (
    <>
      <PageHeader
        title={t("wallets.title")}
        actions={
          <>
            <Button asChild variant="ghost">
              <Link
                href={{
                  pathname: "/wallets",
                  query: buildQuery({ archived: showArchived ? undefined : "1", type: filters.type }),
                }}
              >
                {t("wallets.showArchived")}
              </Link>
            </Button>
            <FormDialog
              trigger={
                <Button>
                  <Plus className="size-4" />
                  {t("wallets.new")}
                </Button>
              }
              title={t("wallets.new")}
            >
              {<WalletForm />}
            </FormDialog>
          </>
        }
      />
      <WalletTypeFilter type={filters.type} archived={showArchived} />
      {!fresh ? (
        <p role="status" className="text-sm text-muted-foreground">
          {t("interest.refreshFailed")}
        </p>
      ) : null}
      {wallets.length === 0 ? (
        <EmptyState icon={Wallet} message={filters.type ? t("common.noResults") : t("wallets.empty")} />
      ) : (
        <div className="grid grid-cols-1 gap-4 @min-[34rem]/main:grid-cols-2 @min-[56rem]/main:grid-cols-3">
          {wallets.map((wallet) => (
            <WalletCard
              key={wallet.id}
              wallet={wallet}
              interest={
                isInterestEligible(wallet) ? (
                  <InterestSection
                    wallet={wallet}
                    terms={termsByWallet.get(wallet.id) ?? []}
                    postings={postingsByWallet.get(wallet.id) ?? []}
                    preview={previews.get(wallet.id)}
                    today={today}
                  />
                ) : null
              }
            />
          ))}
        </div>
      )}
    </>
  );
}
