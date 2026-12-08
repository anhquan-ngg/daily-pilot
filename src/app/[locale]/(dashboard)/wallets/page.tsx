import { Plus, Wallet } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmptyState } from "@/components/shared/empty-state";
import { FormDialog } from "@/components/shared/form-dialog";
import { NativeSelect } from "@/components/shared/native-select";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Link } from "@/i18n/navigation";
import { getAppContext } from "@/lib/auth/context";
import { WalletCard } from "@/modules/wallet/components/wallet-card";
import { WalletForm } from "@/modules/wallet/components/wallet-form";
import { WALLET_TYPES, walletFilterSchema } from "@/modules/wallet/schemas/wallet";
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
  const { client } = await getAppContext(locale);
  const wallets = await listWallets(client, { includeArchived: showArchived, type: filters.type });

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
            <Button asChild variant="ghost" size="sm">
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
      <form method="get" className="flex flex-wrap items-end gap-3">
        {showArchived ? <input type="hidden" name="archived" value="1" /> : null}
        <div className="w-full space-y-1.5 sm:w-64">
          <Label htmlFor="f-wallet-type">{t("common.type")}</Label>
          <NativeSelect id="f-wallet-type" name="type" defaultValue={filters.type ?? ""} aria-label={t("common.type")}>
            <option value="">{t("common.all")}</option>
            {WALLET_TYPES.map((type) => (
              <option key={type} value={type}>
                {t(`wallets.types.${type}`)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <Button type="submit" variant="secondary">
          {t("common.filter")}
        </Button>
        {filters.type ? (
          <Button asChild variant="ghost">
            <Link href={{ pathname: "/wallets", query: buildQuery({ archived: showArchived ? "1" : undefined }) }}>
              {t("common.reset")}
            </Link>
          </Button>
        ) : null}
      </form>
      {wallets.length === 0 ? (
        <EmptyState icon={Wallet} message={filters.type ? t("common.noResults") : t("wallets.empty")} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {wallets.map((wallet) => (
            <WalletCard key={wallet.id} wallet={wallet} />
          ))}
        </div>
      )}
    </>
  );
}
