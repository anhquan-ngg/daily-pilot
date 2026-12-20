import type { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  tone = "default",
  className,
}: {
  label: string;
  value: ReactNode;
  tone?: "default" | "success" | "danger";
  className?: string;
}) {
  return (
    <Card size="sm" className={className}>
      <CardContent>
        <dl className="space-y-2">
          <dt className="text-sm font-semibold">{label}</dt>
          <dd
            className={cn(
              "text-xl leading-snug font-semibold [overflow-wrap:anywhere] tabular-nums tracking-tight",
              tone === "success" && "text-success",
              tone === "danger" && "text-destructive",
            )}
          >
            {value}
          </dd>
        </dl>
      </CardContent>
    </Card>
  );
}
