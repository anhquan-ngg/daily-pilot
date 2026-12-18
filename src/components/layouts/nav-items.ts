import {
  Calendar,
  CalendarClock,
  ChartColumn,
  CreditCard,
  LayoutDashboard,
  ListChecks,
  Receipt,
  Settings,
  Timer,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export type NavItem = { href: string; labelKey: string; icon: LucideIcon };
export type NavGroup = { titleKey?: string; items: NavItem[] };

export const NAV_GROUPS: NavGroup[] = [
  { items: [{ href: "/", labelKey: "overview", icon: LayoutDashboard }] },
  {
    titleKey: "finance",
    items: [
      { href: "/wallets", labelKey: "wallets", icon: Wallet },
      { href: "/transactions", labelKey: "transactions", icon: Receipt },
      { href: "/debts", labelKey: "debts", icon: CreditCard },
    ],
  },
  {
    titleKey: "productivity",
    items: [
      { href: "/tasks", labelKey: "tasks", icon: ListChecks },
      { href: "/calendar", labelKey: "calendar", icon: Calendar },
      { href: "/time", labelKey: "time", icon: Timer },
    ],
  },
  {
    items: [
      { href: "/insights", labelKey: "insights", icon: ChartColumn },
      { href: "/settings", labelKey: "settings", icon: Settings },
    ],
  },
];

export const MOBILE_TABS: NavItem[] = [
  { href: "/", labelKey: "overview", icon: LayoutDashboard },
  { href: "/transactions", labelKey: "transactions", icon: Receipt },
  { href: "/tasks", labelKey: "tasks", icon: ListChecks },
  { href: "/time", labelKey: "time", icon: CalendarClock },
];
