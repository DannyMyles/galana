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
import { RECORD_DOCTYPES, startForRecord, startHref, WORKFLOW_DOCTYPES } from "@/lib/data/workflows"

export default async function StationsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePermission(["stations:monitor", "stations:manage"])
  const raw = await searchParams
  const filters = stationFiltersSchema.parse({ search: raw.search, region: raw.region, status: raw.status, page: raw.page })

  const [{ rows, totalRows, pageSize, regions }, dealers, products] = await Promise.all([getStations(filters), getDealersForSelect(), getFuelProductsForSelect()])
  const canManage = hasPermission(user.roles, "stations:manage")
  // New stations and deactivations are Frappe workflows: their start roles decide who gets the buttons, and the
  // deactivation's Station link filter (in Frappe) decides which stations can be deactivated.
  const [addHref, deactivate] = await Promise.all([
    startHref(user.email as string, WORKFLOW_DOCTYPES.stationCreation),
    startForRecord(user.email as string, WORKFLOW_DOCTYPES.stationDeactivation, RECORD_DOCTYPES.station),
  ])
  const deactivateHrefs = Object.fromEntries(rows.filter((r) => deactivate?.allows(r.id)).map((r) => [r.id, deactivate!.href(r.id)]))

  return (
    <div>
      <PageHeader
        title="Stations"
        actions={addHref ? <AddButton showLabel label="Add station" render={<Link href={addHref} />} nativeButton={false} /> : undefined}
      />
      <StationsSubNav />
      <StationsFilters regions={regions} />
      <StationsTable rows={rows} totalRows={totalRows} pageSize={pageSize} dealers={dealers} products={products} canManage={canManage} deactivateHrefs={deactivateHrefs} />
    </div>
  )
}
