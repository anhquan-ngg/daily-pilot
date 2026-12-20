import type { ComponentProps } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export function NativeSelect({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <div className="relative min-w-0">
      <select
        className={cn(
          "native-select peer h-10 w-full min-w-0 cursor-pointer truncate rounded-tile border border-input bg-card py-1 pr-9 pl-3 text-base text-card-foreground outline-none motion-safe:transition-colors motion-safe:duration-150 enabled:hover:border-ring/60 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive md:h-9 md:text-sm",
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
