import type { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  tone = "default",
  icon,
}: {
  label: string;
  value: ReactNode;
  tone?: "default" | "success" | "danger";
  icon?: ReactNode;
}) {
  return (
    <Card size="sm">
      <CardContent className="space-y-1">
        <div className="flex items-center justify-between gap-2 text-sm font-medium text-muted-foreground">
          <span>{label}</span>
          {icon ? (
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground">
              {icon}
            </span>
          ) : null}
        </div>
        <div
          className={cn(
            "text-xl font-semibold tabular-nums tracking-tight sm:text-2xl",
            tone === "success" && "text-success",
            tone === "danger" && "text-destructive",
          )}
        >
          {value}
        </div>
      </CardContent>
    </Card>
  );
}
