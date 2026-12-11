import { PageHeader } from "@/components/shared/page-header"
import { QueryTabs } from "@/components/shared/sub-nav"
import { FilterBar, SearchFilter, SelectFilter } from "@/components/shared/filters"
import { ErrorState } from "@/components/shared/error-state"
import { StationsSubNav } from "@/components/stations/stations-subnav"
import { WorkflowList } from "@/components/workflows/workflow-list"
import { StartRequestMenu } from "@/components/workflows/start-request-menu"
import { requirePermission } from "@/lib/rbac/guard"
import { WORKFLOW_AREAS } from "@/lib/data/workflows"
import { getWorkflowCatalog, listWorkflowRequests } from "@/lib/integrations/fuel-card-partner"

export const dynamic = "force-dynamic"

const AREA = WORKFLOW_AREAS.find((a) => a.key === "stations")!

const SCOPES = [
  { label: "In progress", value: "open" },
  { label: "Waiting on me", value: "tasks" },
  { label: "Completed", value: "closed" },
  { label: "Started by me", value: "mine" },
]

const EMPTY: Record<string, [string, string]> = {
  tasks: ["Nothing waiting for you", "Requests appear here when a step is assigned to your role."],
  open: ["No requests in progress", "Use New request to start one."],
  closed: ["No completed requests", "Finished and cancelled requests are listed here."],
  mine: ["You have not started any requests", "Requests you start are listed here."],
}

/** Station network requests (new stations, dealers, POS, deactivations, EPRA prices, onboarding): like a Frappe list view. */
export default async function StationRequestsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requirePermission("workflows:view")
  const actor = user.email as string
  const raw = await searchParams
  const scope = SCOPES.some((s) => s.value === raw.scope) ? raw.scope! : "open"
  let catalog, rows
  try {
    catalog = (await getWorkflowCatalog(actor)).filter((w) => w.portalArea === AREA.key)
    const codes = new Set(catalog.map((w) => w.code))
    const code = codes.has(raw.code ?? "") ? raw.code : undefined
    rows = (
      await listWorkflowRequests(actor, {
        code,
        search: raw.search || undefined,
        scope: scope === "tasks" ? "tasks" : scope === "mine" ? "mine" : "all",
        status: scope === "open" ? "open" : scope === "closed" ? "closed" : undefined,
      })
    ).filter((r) => codes.has(r.code))
  } catch (error) {
    return (
      <div>
        <PageHeader title="Station requests" />
        <ErrorState title="Requests are unavailable" description={error instanceof Error ? error.message : "The JPL ERP could not be reached."} />
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title="Station requests"
        actions={<StartRequestMenu workflows={catalog.filter((w) => w.canCreate).map((w) => ({ code: w.code, label: w.label, description: w.description }))} />}
      />
      <StationsSubNav />
      <QueryTabs param="scope" tabs={SCOPES} />
      <FilterBar>
        <SearchFilter placeholder="Search by request or name…" />
        <SelectFilter param="code" placeholder="All request types" options={catalog.map((w) => ({ value: w.code, label: w.label }))} />
      </FilterBar>
      <WorkflowList rows={rows} emptyTitle={EMPTY[scope][0]} emptyDescription={EMPTY[scope][1]} />
    </div>
  )
}
