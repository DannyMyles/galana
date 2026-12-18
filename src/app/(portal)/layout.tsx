import { redirect } from "next/navigation"
import { auth } from "@/auth"
import { PortalShell } from "@/components/layout/portal-shell"
import type { TopbarNotification } from "@/components/layout/topbar"
import { hasPermission } from "@/lib/rbac/roles"
import { FuelCardOfflineBanner } from "@/components/fuelings/fuel-card-offline-banner"
import { TimeZoneProvider } from "@/components/shared/time-zone"
import { getErpTimeZone, getFuelCardStatus, getWorkflowCatalog, getWorkflowTaskCounts, listWorkflowNotifications } from "@/lib/integrations/fuel-card-partner"
import { areaOf } from "@/lib/data/workflows"

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const session = await auth()

  if (!session?.user) {
    redirect("/login")
  }

  const roles = session.user.roles
  const notifications: TopbarNotification[] = []
  const navBadges: Record<string, number> = {}
  let taskCount = 0

  // OMC Portal Workflows: tasks waiting on this user, and unread workflow notifications from Frappe.
  // A Frappe outage must not take the portal shell down, so failures leave the bell empty.
  if (session.user.email && hasPermission(roles, "workflows:view")) {
    const actor = session.user.email
    const [counts, feed, catalog] = await Promise.all([
      getWorkflowTaskCounts(actor).catch(() => null),
      listWorkflowNotifications(actor).catch(() => null),
      getWorkflowCatalog(actor).catch(() => []),
    ])
    taskCount = counts?.total ?? 0
    for (const [code, n] of Object.entries(counts?.byCode ?? {})) {
      const workflow = catalog.find((w) => w.code === code)
      const area = workflow ? areaOf(workflow) : null
      // The sidebar item the area's list sits under shows how many of its requests wait on this user.
      if (area && n) navBadges[area.navHref] = (navBadges[area.navHref] ?? 0) + n
    }
    for (const n of (feed?.rows ?? []).filter((r) => !r.read).slice(0, 6)) {
      notifications.push({
        id: n.id,
        title: n.title,
        description: n.body.slice(0, 120),
        href: n.code && n.requestId ? `/workflows/${n.code}/${encodeURIComponent(n.requestId)}?n=${encodeURIComponent(n.id)}` : "/workflows",
      })
    }
  }

  // Fuel card offline (wallet too low to authorise fuelings): everyone who deals with fuelings or funding sees it.
  const fuelCard = hasPermission(roles, ["fuelings:view", "wallet:view", "statement:view"])
    ? await getFuelCardStatus().catch(() => null)
    : null
  const timeZone = await getErpTimeZone()

  return (
    <TimeZoneProvider value={timeZone}>
    <PortalShell
      roles={roles}
      userName={session.user.name ?? session.user.email ?? "User"}
      primaryRole={roles[0]}
      notifications={notifications}
      navBadges={navBadges}
      taskCount={taskCount}
    >
      {fuelCard && <FuelCardOfflineBanner status={fuelCard} timeZone={timeZone} />}
      {children}
    </PortalShell>
    </TimeZoneProvider>
  )
}
