"use client";

import { Languages } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { usePathname, useRouter } from "@/i18n/navigation";
import { isLocale, routing, type Locale } from "@/i18n/routing";

const LABELS: Record<Locale, string> = { vi: "Tiếng Việt", en: "English" };

export function LocaleSwitcher({ loginSearch }: { loginSearch?: { next?: string; error?: string } }) {
  const t = useTranslations("nav");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("language")}
          className={loginSearch && "h-11 w-auto gap-2 rounded-full border-border bg-card px-4 shadow-panel"}
        >
          <Languages className="size-4" />
          {loginSearch ? (
            <span className="uppercase" aria-hidden>
              {locale}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup
          value={locale}
          onValueChange={(next) => {
            if (isLocale(next)) {
              router.replace(loginSearch ? { pathname, query: loginSearch } : pathname, { locale: next });
            }
          }}
        >
          {routing.locales.map((value) => (
            <DropdownMenuRadioItem key={value} value={value}>
              {LABELS[value]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
