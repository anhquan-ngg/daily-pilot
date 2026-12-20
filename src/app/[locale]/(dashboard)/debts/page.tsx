import { CreditCard } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmptyState } from "@/components/shared/empty-state";
import { FormDialog } from "@/components/shared/form-dialog";
import { Money } from "@/components/shared/money";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { getAppContext } from "@/lib/auth/context";
import { todayIn } from "@/lib/utils/dates";
import { DebtForm } from "@/modules/debt/components/debt-forms";
import { catchUpDebts, listDebts } from "@/modules/debt/services/debt-service";

export default async function DebtsPage({ params }: PageProps<"/[locale]/debts">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { client, preferences } = await getAppContext(locale);
  const today = todayIn(preferences.timezone);
  const t = await getTranslations();
  const fresh = await catchUpDebts(client);
  const debts = await listDebts(client);
  const active = debts.filter((debt) => debt.archived_at === null);
  const total = (field: "outstanding" | "principal" | "charged_interest" | "accrued_interest" | "overdue_amount") =>
    active.reduce((sum, debt) => sum + Number(debt[field]), 0);
  return (
    <>
      <PageHeader
        title={t("debts.title")}
        actions={
          <FormDialog title={t("debts.new")} trigger={<Button>{t("debts.new")}</Button>}>
            <DebtForm today={today} />
          </FormDialog>
        }
      />
      {!fresh ? (
        <p role="status" className="text-sm text-muted-foreground">
          {t("debts.refreshFailed")}
        </p>
      ) : null}
      {debts.length === 0 ? (
        <EmptyState icon={CreditCard} message={t("debts.empty")} />
      ) : (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard label={t("debts.outstanding")} value={<Money amount={total("outstanding")} />} />
            <StatCard label={t("debts.principal")} value={<Money amount={total("principal")} />} />
            <StatCard label={t("debts.chargedInterest")} value={<Money amount={total("charged_interest")} />} />
            <StatCard label={t("debts.accruedInterest")} value={<Money amount={total("accrued_interest")} />} />
            <StatCard label={t("debts.overdue")} value={<Money amount={total("overdue_amount")} />} />
          </section>
          <section className="grid gap-4 md:grid-cols-2">
            {debts.map((debt) => (
              <Card key={debt.wallet_id}>
                <CardHeader>
                  <CardTitle>
                    <Link href={`/debts/${debt.wallet_id}`} className="hover:underline">
                      {debt.name}
                    </Link>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <Badge variant="secondary">{t(`debts.status.${debt.status}`)}</Badge>
                  <p>
                    {t(`wallets.types.${debt.type}`)} · <Money amount={Number(debt.outstanding)} />
                  </p>
                  {debt.next_due_date ? (
                    <p className="text-sm text-muted-foreground">
                      {t("debts.nextDue", { date: debt.next_due_date })} ·{" "}
                      <Money amount={Number(debt.next_due_amount)} />
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            ))}
          </section>
        </>
      )}
    </>
  );
}
