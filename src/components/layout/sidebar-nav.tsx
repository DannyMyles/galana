"use client"

import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowLeftDoubleIcon, ArrowRightDoubleIcon } from "@hugeicons/core-free-icons"
import { cn } from "@/lib/utils"
import { hasPermission, type Role } from "@/lib/rbac/roles"
import { PORTAL_NAV_GROUPS, type PortalNavItem } from "@/lib/nav/portal-nav"
import { ChevronDownIcon } from "@/components/icons"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

const ROW = "group relative flex items-center text-[14px] font-medium outline-none transition-all duration-150 focus-visible:ring-[3px] focus-visible:ring-[#1226AA]/40"
const ACTIVE = "bg-gradient-to-r from-[#1226AA]/[0.12] to-[#1226AA]/[0.03] text-[#1226AA]"
const IDLE = "text-[#5E6182] hover:bg-[#F3F4FB] hover:text-[#0B0B33]"

function Badge({ count, collapsed }: { count?: number; collapsed: boolean }) {
  if (!count) return null
  return collapsed ? (
    <span className="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-[#EB2239] ring-2 ring-white" aria-label={`${count} waiting`} />
  ) : (
    <span className="ml-auto rounded-full bg-[#EB2239] px-2 py-0.5 text-[11px] font-semibold text-white" aria-label={`${count} waiting`}>
      {count}
    </span>
  )
}

export function SidebarNav({
  roles,
  collapsed,
  onToggle,
  badges = {},
}: {
  roles: Role[]
  collapsed: boolean
  onToggle: () => void
  /** Counts shown beside menu items, keyed by href (e.g. workflow tasks waiting for this user). */
  badges?: Record<string, number>
}) {
  const pathname = usePathname()
  const canSee = (item: PortalNavItem) => hasPermission(roles, item.permission)
  const groups = PORTAL_NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter(canSee) })).filter((g) => g.items.length > 0)
  const isActive = (item: PortalNavItem) => pathname.startsWith(item.href)
  // An item with tabs opens the first tab this user may see.
  const hrefOf = (item: PortalNavItem) => item.tabs?.find((t) => hasPermission(roles, t.permission))?.href ?? item.href
  // Parents open on the page you are on; the user can open or close any of them.
  const [toggled, setToggled] = useState<Record<string, boolean>>({})
  const isOpen = (label: string, active: boolean) => toggled[label] ?? active

  const leaf = (item: PortalNavItem, child = false) => {
    const active = isActive(item)
    const Icon = item.icon
    return (
      <Link
        key={item.href}
        href={hrefOf(item)}
        title={collapsed ? item.label : undefined}
        aria-label={item.label}
        aria-current={active ? "page" : undefined}
        className={cn(
          ROW,
          collapsed ? "size-11 justify-center rounded-xl" : child ? "gap-3 rounded-lg py-2 pr-3 pl-[46px] text-[13.5px]" : "gap-3.5 rounded-xl px-3.5 py-3",
          active ? ACTIVE : IDLE,
        )}
      >
        {active && !collapsed && !child && <span className="absolute top-1/2 left-0 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-[#1226AA]" />}
        {!child && <Icon className={cn("size-[22px] shrink-0 transition-transform", !active && "group-hover:scale-105")} />}
        {!collapsed && <span className="truncate">{item.label}</span>}
        <Badge count={badges[item.href]} collapsed={collapsed} />
      </Link>
    )
  }

  return (
    <aside
      className={cn(
        "sticky top-0 z-30 h-screen shrink-0 transition-[width] duration-200 ease-in-out",
        collapsed ? "w-[76px]" : "w-64"
      )}
    >
      <div className="flex h-full flex-col overflow-hidden bg-white shadow-[2px_0_24px_rgba(11,11,51,0.05)]">
        <div className={cn("flex shrink-0 items-center", collapsed ? "h-20 justify-center" : "h-28 px-7")}>
          {collapsed ? (
            <Image src="/logo-icon.png" alt="Galana Energies" width={40} height={36} className="h-9 w-auto" priority />
          ) : (
            <Image
              src="/galana-logo.jpeg"
              alt="Galana Energies"
              width={177}
              height={162}
              className="h-[76px] w-auto"
              priority
            />
          )}
        </div>

        <nav className={cn("flex flex-1 flex-col gap-1 overflow-y-auto py-2", collapsed ? "items-center px-3" : "px-4")}>
          {groups.map((group) => {
            // A group with one page the user can see is shown as that page.
            if (group.items.length === 1) return leaf(group.items[0])
            const active = group.items.some(isActive)
            const count = group.items.reduce((n, i) => n + (badges[i.href] ?? 0), 0)
            const Icon = group.icon
            if (collapsed) {
              return (
                <DropdownMenu key={group.label}>
                  <DropdownMenuTrigger
                    title={group.label}
                    aria-label={group.label}
                    className={cn(ROW, "size-11 justify-center rounded-xl", active ? ACTIVE : IDLE)}
                  >
                    <Icon className="size-[22px] shrink-0" />
                    <Badge count={count} collapsed />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent side="right" align="start" sideOffset={12} className="w-56">
                    <DropdownMenuGroup>
                    <DropdownMenuLabel>{group.label}</DropdownMenuLabel>
                    {group.items.map((item) => (
                      <DropdownMenuItem key={item.href} render={<Link href={hrefOf(item)} />} className={cn(isActive(item) && "font-semibold text-[#1226AA]")}>
                        {item.label}
                        {badges[item.href] ? <span className="ml-auto text-xs font-semibold text-[#EB2239]">{badges[item.href]}</span> : null}
                      </DropdownMenuItem>
                    ))}
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              )
            }
            const open = isOpen(group.label, active)
            return (
              <div key={group.label} className="flex flex-col gap-0.5">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setToggled({ ...toggled, [group.label]: !open })}
                  className={cn(ROW, "gap-3.5 rounded-xl px-3.5 py-3 text-left", active && !open ? ACTIVE : active ? "text-[#1226AA]" : IDLE)}
                >
                  <Icon className="size-[22px] shrink-0" />
                  <span className="truncate">{group.label}</span>
                  {!open && <Badge count={count} collapsed={false} />}
                  <ChevronDownIcon className={cn("size-4 shrink-0 transition-transform", !(count && !open) && "ml-auto", open && "rotate-180")} />
                </button>
                {open && group.items.map((item) => leaf(item, true))}
              </div>
            )
          })}
        </nav>

        {!collapsed && (
          <p className="px-7 py-5 text-[11px] text-[#9A9DB8]">© {new Date().getFullYear()} Galana Energies</p>
        )}
      </div>

      <button
        type="button"
        onClick={onToggle}
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        className="absolute top-1/2 -right-4 z-10 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#000037] shadow-lg ring-1 ring-black/10 transition-all hover:bg-[#EB2239] hover:text-white"
      >
        <HugeiconsIcon icon={collapsed ? ArrowRightDoubleIcon : ArrowLeftDoubleIcon} size={16} strokeWidth={2} />
      </button>
    </aside>
  )
}
