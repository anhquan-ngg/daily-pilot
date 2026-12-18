import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ConfirmAction } from "@/components/shared/confirm-delete";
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
import { uuidSchema } from "@/lib/validation/common";
import { reverseRepaymentAction } from "@/modules/debt/actions";
import { DebtMetadataForm, DebtTermsForm, RepaymentForm } from "@/modules/debt/components/debt-forms";
import { catchUpDebts, getDebtHistory, listDebts, listRepaymentSources } from "@/modules/debt/services/debt-service";
import { TransactionForm } from "@/modules/transaction/components/transaction-forms";
import { listCategories } from "@/modules/transaction/services/transaction-service";
import { archiveWalletAction } from "@/modules/wallet/actions";
import { listWallets } from "@/modules/wallet/services/wallet-service";

export default async function DebtPage({ params, searchParams }: PageProps<"/[locale]/debts/[walletId]">) {
  const { locale, walletId } = await params;
  const pageParam = (await searchParams).page;
  const repaymentPage = Math.max(
    1,
    Number.parseInt(Array.isArray(pageParam) ? pageParam[0] : (pageParam ?? ""), 10) || 1,
  );
  setRequestLocale(locale);
  if (!uuidSchema.safeParse(walletId).success) notFound();
  const { client, preferences } = await getAppContext(locale);
  const today = todayIn(preferences.timezone);
  const t = await getTranslations();
  const fresh = await catchUpDebts(client);
  const debt = (await listDebts(client)).find((item) => item.wallet_id === walletId);
  if (!debt) notFound();
  const [history, wallets, categories, sources] = await Promise.all([
    getDebtHistory(client, walletId, repaymentPage),
    listWallets(client, { includeArchived: true }),
    listCategories(client),
    listRepaymentSources(client),
  ]);
  const walletNames = new Map(wallets.map(({ id, name }) => [id, name]));
  const debtWallet = wallets.find((w) => w.id === walletId);
  const openingDebt = -Number(debtWallet?.opening_balance ?? 0);
  const { page, pageCount } = history.repaymentPage;
  const pageHref = (target: number) => ({ pathname: `/debts/${walletId}`, query: { page: String(target) } });
  return (
    <>
      <Link href="/debts" className="text-sm text-primary hover:underline">
        {t("debts.title")}
      </Link>
      <PageHeader
        title={debt.name}
        description={t(`wallets.types.${debt.type}`)}
        actions={
          !debt.archived_at && debtWallet ? (
            <div className="flex flex-wrap gap-2">
              <FormDialog
                title={t("debts.purchase")}
                trigger={<Button variant="outline">{t("debts.purchase")}</Button>}
              >
                <TransactionForm today={today} wallets={[debtWallet]} categories={categories} debtPurchase />
              </FormDialog>
              {fresh && Number(debt.outstanding) > 0 && sources.length > 0 ? (
                <FormDialog title={t("debts.repay")} trigger={<Button>{t("debts.repay")}</Button>}>
                  <RepaymentForm today={today} debt={debt} sources={sources} />
                </FormDialog>
              ) : null}
            </div>
          ) : null
        }
      />
      {!fresh ? (
        <p role="status" className="text-sm text-muted-foreground">
          {t("debts.refreshFailed")}
        </p>
      ) : null}
      {!debt.archived_at && Number(debt.outstanding) > 0 && sources.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("debts.noSources")}</p>
      ) : null}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard label={t("debts.openingDebt")} value={<Money amount={openingDebt} />} />
        <StatCard label={t("debts.outstanding")} value={<Money amount={Number(debt.outstanding)} />} />
        <StatCard label={t("debts.principal")} value={<Money amount={Number(debt.principal)} />} />
        <StatCard label={t("debts.chargedInterest")} value={<Money amount={Number(debt.charged_interest)} />} />
        <StatCard label={t("debts.accruedInterest")} value={<Money amount={Number(debt.accrued_interest)} />} />
        <StatCard label={t("debts.overdue")} value={<Money amount={Number(debt.overdue_amount)} />} />
      </section>
      <Card>
        <CardHeader>
          <CardTitle>{t("debts.details")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Badge variant="secondary">{t(`debts.status.${debt.status}`)}</Badge>
          {debt.creditor ? (
            <p>
              {t("debts.creditor")}: {debt.creditor}
            </p>
          ) : null}
          {debt.credit_limit === null ? null : (
            <p>
              {t("debts.creditLimit")}: <Money amount={Number(debt.credit_limit)} />
            </p>
          )}
          {debt.next_due_date ? (
            <p>
              {t("debts.nextDue", { date: debt.next_due_date })} · <Money amount={Number(debt.next_due_amount)} />
            </p>
          ) : null}
          <p>
            {t("interest.ratePerPeriod", { rate: debt.rate, period: t(`interest.periods.${debt.rate_period}`) })} ·{" "}
            {t(`debts.methods.${debt.compounding}`)} · {t(`interest.frequencies.${debt.posting_frequency}`)}
          </p>
          <div className="flex flex-wrap gap-2">
            {!debt.archived_at ? (
              <>
                <FormDialog title={t("debts.edit")} trigger={<Button variant="outline">{t("debts.edit")}</Button>}>
                  <DebtMetadataForm debt={debt} />
                </FormDialog>
                <FormDialog
                  title={t("interest.settings")}
                  trigger={<Button variant="outline">{t("interest.settings")}</Button>}
                >
                  <DebtTermsForm debt={debt} today={today} />
                </FormDialog>
              </>
            ) : null}
            {debt.archived_at || (fresh && Number(debt.outstanding) === 0 && Number(debt.accrued_interest) === 0) ? (
              <ConfirmAction
                action={archiveWalletAction}
                fields={{ id: walletId, archived: debt.archived_at ? "false" : "true" }}
                title={debt.archived_at ? t("common.restore") : t("wallets.archiveTitle")}
                body={debt.archived_at ? debt.name : t("wallets.archiveBody")}
                confirmLabel={debt.archived_at ? t("common.restore") : t("common.archive")}
                destructive={!debt.archived_at}
                trigger={
                  <Button variant="outline">{debt.archived_at ? t("common.restore") : t("common.archive")}</Button>
                }
              />
            ) : null}
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("debts.statements")}</CardTitle>
        </CardHeader>
        <CardContent>
          {history.statements.length === 0 ? (
            <p>{t("debts.noStatements")}</p>
          ) : (
            <ul className="divide-y">
              {history.statements.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
                  <span>
                    {s.statement_date} · {t("debts.nextDue", { date: s.due_date })}
                  </span>
                  <span>
                    <Money amount={Number(s.remaining)} /> / <Money amount={Number(s.statement_balance)} />
                  </span>
                  <Badge variant={s.status === "overdue" ? "destructive" : "secondary"}>
                    {t(`debts.statementStatus.${s.status}`)}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("debts.repayments")}</CardTitle>
        </CardHeader>
        <CardContent>
          {history.repayments.length === 0 ? (
            <p>{t("debts.noRepayments")}</p>
          ) : (
            <ul className="divide-y">
              {history.repayments.map((r) => (
                <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm">
                  <div>
                    <p>
                      {r.occurred_on} · {walletNames.get(r.source_wallet_id)} ·{" "}
                      <Money amount={Number(r.amount) * (r.kind === "reversal" ? -1 : 1)} />
                    </p>
                    <p className="text-muted-foreground">
                      {t("debts.principal")}: <Money amount={Number(r.principal_amount)} /> ·{" "}
                      {t("debts.chargedInterest")}: <Money amount={Number(r.interest_amount)} />
                    </p>
                    {r.note ? <p className="break-all text-muted-foreground">{r.note}</p> : null}
                  </div>
                  {r.kind === "reversal" || history.reversedIds.has(r.id) ? (
                    <Badge variant="secondary">
                      {t(r.kind === "reversal" ? "interest.reversal" : "interest.reversed")}
                    </Badge>
                  ) : fresh && !debt.archived_at ? (
                    <ConfirmAction
                      action={reverseRepaymentAction}
                      fields={{ id: r.id }}
                      title={t("debts.reverse")}
                      body={t("debts.reverseBody")}
                      confirmLabel={t("debts.reverse")}
                      trigger={
                        <Button variant="outline" size="sm">
                          {t("debts.reverse")}
                        </Button>
                      }
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          {pageCount > 1 ? (
            <nav className="mt-3 flex items-center justify-between" aria-label="Pagination">
              <Button asChild variant="outline" size="sm" disabled={page <= 1}>
                <Link href={pageHref(Math.max(1, page - 1))} aria-disabled={page <= 1}>
                  {t("common.previous")}
                </Link>
              </Button>
              <span className="text-sm text-muted-foreground">{t("common.pageOf", { page, count: pageCount })}</span>
              <Button asChild variant="outline" size="sm" disabled={page >= pageCount}>
                <Link href={pageHref(Math.min(pageCount, page + 1))} aria-disabled={page >= pageCount}>
                  {t("common.next")}
                </Link>
              </Button>
            </nav>
          ) : null}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("interest.history")}</CardTitle>
        </CardHeader>
        <CardContent>
          {history.charges.length === 0 ? (
            <p>{t("interest.historyEmpty")}</p>
          ) : (
            <ul className="divide-y">
              {history.charges.map((c) => (
                <li key={c.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                  <span>
                    {t("interest.periodLabel", { from: c.period_start, to: c.period_end })} ·{" "}
                    {t("interest.postedOn", { date: c.posted_on })}
                  </span>
                  <span>
                    <Money amount={Number(c.amount)} /> · {t(`debts.chargeStatus.${c.status}`)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {history.terms.length ? (
            <details className="mt-4 text-sm">
              <summary>{t("debts.termsHistory")}</summary>
              <ul className="space-y-1 py-2">
                {history.terms.map((term) => (
                  <li key={term.id}>
                    {term.effective_from} ·{" "}
                    {t("interest.ratePerPeriod", {
                      rate: term.rate,
                      period: t(`interest.periods.${term.rate_period}`),
                    })}{" "}
                    · {t(`debts.methods.${term.compounding}`)} · {t(`interest.frequencies.${term.posting_frequency}`)}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </CardContent>
      </Card>
    </>
  );
}
