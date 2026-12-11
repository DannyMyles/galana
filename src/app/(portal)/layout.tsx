import { redirect } from "next/navigation"
import { auth } from "@/auth"
import { PortalShell } from "@/components/layout/portal-shell"
import type { TopbarNotification } from "@/components/layout/topbar"
import { hasPermission } from "@/lib/rbac/roles"
import { FuelCardOfflineBanner } from "@/components/fuelings/fuel-card-offline-banner"
import { getFuelCardStatus, getWorkflowTaskCounts, listWorkflowNotifications } from "@/lib/integrations/fuel-card-partner"

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const session = await auth()

  if (!session?.user) {
    redirect("/login")
  }

  const roles = session.user.roles
  const notifications: TopbarNotification[] = []
  const navBadges: Record<string, number> = {}

  // OMC Portal Workflows: tasks waiting on this user, and unread workflow notifications from Frappe.
  // A Frappe outage must not take the portal shell down, so failures leave the bell empty.
  if (session.user.email && hasPermission(roles, "workflows:view")) {
    const actor = session.user.email
    const [counts, feed] = await Promise.all([
      getWorkflowTaskCounts(actor).catch(() => null),
      listWorkflowNotifications(actor).catch(() => null),
    ])
    if (counts?.total) {
      navBadges["/workflows"] = counts.total
      notifications.push({
        id: "workflow-tasks",
        title: `${counts.total} workflow task${counts.total > 1 ? "s" : ""} waiting for you`,
        description: "Approvals and steps assigned to your role",
        href: "/workflows?scope=tasks",
      })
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

  return (
    <PortalShell
      roles={roles}
      userName={session.user.name ?? session.user.email ?? "User"}
      primaryRole={roles[0]}
      notifications={notifications}
      navBadges={navBadges}
    >
      {fuelCard && <FuelCardOfflineBanner status={fuelCard} />}
      {children}
    </PortalShell>
  )
}
