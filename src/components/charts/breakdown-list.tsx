import type { ReactNode } from "react";

export type BreakdownItem = { key: string; label: string; value: number; display: ReactNode; color?: string | null };

// Accessible horizontal-bar breakdown; simpler and more legible than a pie for small screens.
export function BreakdownList({ items }: { items: BreakdownItem[] }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="space-y-4">
      {items.map((item) => (
        <li key={item.key} className="space-y-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 text-sm">
            <span className="min-w-0 [overflow-wrap:anywhere]">{item.label}</span>
            <span className="min-w-0 font-medium tabular-nums [overflow-wrap:anywhere]">{item.display}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted" role="presentation">
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.max(2, (item.value / max) * 100)}%`,
                backgroundColor: item.color ?? "var(--brand-ink)",
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
