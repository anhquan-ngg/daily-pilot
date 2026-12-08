import type { ComponentProps } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export function NativeSelect({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <div className="relative min-w-0">
      <select
        className={cn(
          "native-select peer block h-10 w-full min-w-0 cursor-pointer truncate rounded-lg border border-input bg-card py-1 pr-9 pl-3 text-base text-card-foreground shadow-panel outline-none transition-colors enabled:hover:border-ring/60 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive md:h-9 md:text-sm",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground transition-transform peer-open:rotate-180 peer-disabled:opacity-50"
      />
    </div>
  );
}
