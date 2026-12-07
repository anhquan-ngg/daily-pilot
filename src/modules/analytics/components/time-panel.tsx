import { getTranslations } from "next-intl/server";
import { BreakdownList } from "@/components/charts/breakdown-list";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDuration } from "@/lib/utils/dates";
import type { getTimeBreakdown } from "../services/analytics-service";

type Breakdown = Awaited<ReturnType<typeof getTimeBreakdown>>;

export async function TimePanel({ breakdown, title }: { breakdown: Breakdown; title: string }) {
  const t = await getTranslations();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {breakdown.items.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">{t("dashboard.noTime")}</p>
        ) : (
          <BreakdownList
            items={breakdown.items.map((i) => ({
              key: i.category,
              label: t(`time.categories.${i.category}`),
              value: i.seconds,
              display: <span className="font-mono">{formatDuration(i.seconds)}</span>,
            }))}
          />
        )}
      </CardContent>
    </Card>
  );
}
