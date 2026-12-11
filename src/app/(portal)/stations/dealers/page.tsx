import { PageHeader } from "@/components/shared/page-header"
import { StationsSubNav } from "@/components/stations/stations-subnav"
import { DealersTable } from "@/components/stations/dealers-table"
import Link from "next/link"
import { AddButton } from "@/components/shared/add-button"
import { startHref, WORKFLOW_DOCTYPES } from "@/lib/data/workflows"
import { getDealers } from "@/lib/data/dealers"
import { requirePermission } from "@/lib/rbac/guard"
import { hasPermission } from "@/lib/rbac/roles"

export default async function DealersPage() {
  const user = await requirePermission(["stations:monitor", "dealers:manage"])
  const dealers = await getDealers()
  const canManage = hasPermission(user.roles, "dealers:manage")
  // Frappe's Dealer Creation workflow decides who may register a dealer (its start roles), not a portal permission.
  const registerHref = await startHref(user.email as string, WORKFLOW_DOCTYPES.dealerCreation)

  return (
    <div>
      <PageHeader
        title="Dealers"
        actions={registerHref ? <AddButton showLabel label="Register dealer" render={<Link href={registerHref} />} nativeButton={false} /> : undefined}
      />
      <StationsSubNav />
      <DealersTable dealers={dealers} canManage={canManage} />
    </div>
  )
}
