import { Plus, Wallet } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmptyState } from "@/components/shared/empty-state";
import { FormDialog } from "@/components/shared/form-dialog";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { getAppContext } from "@/lib/auth/context";
import { WalletCard } from "@/modules/wallet/components/wallet-card";
import { WalletForm } from "@/modules/wallet/components/wallet-form";
import { listWallets } from "@/modules/wallet/services/wallet-service";

export default async function WalletsPage({ params, searchParams }: PageProps<"/[locale]/wallets">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const showArchived = sp.archived === "1";
  const t = await getTranslations();
  const { client } = await getAppContext(locale);
  const wallets = await listWallets(client, { includeArchived: showArchived });

  return (
    <>
      <PageHeader
        title={t("wallets.title")}
        actions={
          <>
            <Button asChild variant="ghost" size="sm">
              <Link href={{ pathname: "/wallets", query: showArchived ? {} : { archived: "1" } }}>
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
      {wallets.length === 0 ? (
        <EmptyState icon={Wallet} message={t("wallets.empty")} />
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
