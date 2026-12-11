import type { AppIcon } from "@/components/icons"
import {
  LayoutDashboard,
  Ticket,
  ArrowLeftRight,
  AlertTriangle,
  Fuel,
  Users,
  Wallet,
  BarChart3,
  UsersRound,
  ScrollText,
  ShieldCheck,
  SlidersHorizontal,
  Plug,
  Settings,
} from "@/components/icons"
import type { Permission } from "@/lib/rbac/roles"

export interface PortalNavItem {
  label: string
  href: string
  icon: AppIcon
  /** Visible if the user holds ANY of these permissions. */
  permission: Permission | Permission[]
  /** Pages shown as tabs inside this item. The item opens the first tab the user may see. */
  tabs?: PortalNavTab[]
}

export interface PortalNavTab {
  label: string
  href: string
  permission: Permission | Permission[]
}

/** Everything to do with stations, as tabs of the one Stations menu item. */
export const STATIONS_TABS: PortalNavTab[] = [
  { label: "Stations", href: "/stations", permission: ["stations:monitor", "stations:manage"] },
  { label: "Dealers", href: "/stations/dealers", permission: ["stations:monitor", "dealers:manage"] },
  { label: "POS Devices", href: "/stations/pos-devices", permission: ["stations:monitor", "pos-devices:manage"] },
  { label: "EPRA Prices", href: "/stations/epra-prices", permission: ["stations:monitor", "epra-prices:manage"] },
  { label: "Fuelings", href: "/stations/fuelings", permission: "fuelings:view" },
  { label: "Requests", href: "/stations/requests", permission: "workflows:view" },
]

const anyOf = (tabs: PortalNavTab[]) => [...new Set(tabs.flatMap((t) => (Array.isArray(t.permission) ? t.permission : [t.permission])))]

/**
 * A sidebar entry: either one page, or a parent (label + icon) that opens to show its child pages.
 * A parent is listed only if the user can see at least one child; with exactly one visible child it is
 * shown as that page directly, so nobody gets a menu with a single item in it.
 */
export interface PortalNavGroup {
  label: string
  icon: AppIcon
  items: PortalNavItem[]
}

/** Sidebar: a few top-level entries, the rest as child items. */
export const PORTAL_NAV_GROUPS: PortalNavGroup[] = [
  {
    label: "Dashboard",
    icon: LayoutDashboard,
    items: [{ label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, permission: "wallet:view" }],
  },
  {
    label: "Card Activity",
    icon: Ticket,
    items: [
      { label: "Validate Ticket", href: "/validate-ticket", icon: ShieldCheck, permission: "pos:validate-ticket" },
      { label: "Fuel Tickets", href: "/fuel-tickets", icon: Ticket, permission: "tickets:monitor" },
      {
        label: "Transactions",
        href: "/transactions",
        icon: ArrowLeftRight,
        permission: ["transactions:view-all", "transactions:view-station"],
      },
      {
        label: "Failed Transactions",
        href: "/failed-transactions",
        icon: AlertTriangle,
        permission: ["transactions:view-station", "transactions:view-all", "exceptions:resolve", "exceptions:view"],
      },
      { label: "Customers", href: "/customers", icon: Users, permission: "reports:jaguar" },
    ],
  },
  {
    label: "Stations",
    icon: Fuel,
    items: [{ label: "Stations", href: "/stations", icon: Fuel, permission: anyOf(STATIONS_TABS), tabs: STATIONS_TABS }],
  },
  {
    label: "Finance",
    icon: Wallet,
    items: [
      { label: "Funding & Wallet", href: "/funding-wallet", icon: Wallet, permission: "wallet:view" },
      { label: "Statement of Account", href: "/statement", icon: ScrollText, permission: "statement:view" },
      { label: "Adjustments", href: "/adjustments", icon: SlidersHorizontal, permission: ["adjustments:create", "adjustments:approve", "adjustments:view"] },
    ],
  },
  {
    label: "Reports",
    icon: BarChart3,
    items: [
      {
        label: "Reports",
        href: "/reports",
        icon: BarChart3,
        permission: ["reports:finance", "reports:ops", "reports:jaguar", "reports:dealer"],
      },
    ],
  },
  {
    label: "Administration",
    icon: Settings,
    items: [
      { label: "Users", href: "/administration/users", icon: UsersRound, permission: "users:manage" },
      { label: "Audit Log", href: "/administration/audit-log", icon: ScrollText, permission: "audit-log:view" },
      { label: "Integrations", href: "/administration/integrations", icon: Plug, permission: "integrations:view" },
      { label: "Settings", href: "/administration/settings", icon: SlidersHorizontal, permission: ["settings:manage", "discounts:manage"] },
    ],
  },
]

/**
 * Pages switched off for now: not in the menu, and opening their address sends the user to their own
 * start page (see src/lib/nav/hidden-page.ts). Remove a path here to bring its page back (and re-add its menu item).
 */
export const HIDDEN_PAGES = ["/reversals", "/settlements", "/credit-notes", "/reconciliation"] as const

/** Flat, single-level navigation (no section headings). */
export const PORTAL_NAV: PortalNavItem[] = PORTAL_NAV_GROUPS.flatMap((group) => group.items)
