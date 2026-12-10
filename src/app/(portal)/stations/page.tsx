import Link from "next/link"
import { PageHeader } from "@/components/shared/page-header"
import { StationsSubNav } from "@/components/stations/stations-subnav"
import { StationsFilters } from "@/components/stations/stations-filters"
import { StationsTable } from "@/components/stations/stations-table"
import { getStations, getDealersForSelect, getFuelProductsForSelect } from "@/lib/data/stations"
import { stationFiltersSchema } from "@/lib/validations/station"
import { requirePermission } from "@/lib/rbac/guard"
import { hasPermission } from "@/lib/rbac/roles"
import { AddButton } from "@/components/shared/add-button"
import { startHref, WORKFLOW_DOCTYPES } from "@/lib/data/workflows"

export default async function StationsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePermission(["stations:monitor", "stations:manage"])
  const raw = await searchParams
  const filters = stationFiltersSchema.parse({ search: raw.search, region: raw.region, status: raw.status, page: raw.page })

  const [{ rows, totalRows, pageSize, regions }, dealers, products] = await Promise.all([getStations(filters), getDealersForSelect(), getFuelProductsForSelect()])
  const canManage = hasPermission(user.roles, "stations:manage")
  // New stations and deactivations are Frappe workflows; their start links come from the workflow catalog.
  const [addHref, deactivateHref] = canManage
    ? await Promise.all([startHref(user.email as string, WORKFLOW_DOCTYPES.stationCreation), startHref(user.email as string, WORKFLOW_DOCTYPES.stationDeactivation)])
    : [null, null]

  return (
    <div>
      <PageHeader
        title="Stations"
        description="Station master data and product availability. New stations go through Station Creation (OMC and JPL approval, then POS installation) and stay Onboarding until their POS is handed over."
        actions={
          canManage ? (
            addHref ? <AddButton label="Add station" render={<Link href={addHref} />} nativeButton={false} /> : undefined
          ) : undefined
        }
      />
      <StationsSubNav />
      <StationsFilters regions={regions} />
      <StationsTable rows={rows} totalRows={totalRows} pageSize={pageSize} dealers={dealers} products={products} canManage={canManage} deactivateHref={deactivateHref} />
    </div>
  )
}
