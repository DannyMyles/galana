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
  const registerHref = canManage ? await startHref(user.email as string, WORKFLOW_DOCTYPES.dealerCreation) : null

  return (
    <div>
      <PageHeader
        title="Dealers"
        description="Station ownership and settlement information. New dealers are registered through Dealer Creation (OMC approval, director activation and dealer users)."
        actions={registerHref ? <AddButton label="Register dealer" render={<Link href={registerHref} />} nativeButton={false} /> : undefined}
      />
      <StationsSubNav />
      <DealersTable dealers={dealers} canManage={canManage} />
    </div>
  )
}
