import Link from "next/link"
import { PageHeader } from "@/components/shared/page-header"
import { QueryTabs } from "@/components/shared/sub-nav"
import { FilterBar, SearchFilter, SelectFilter } from "@/components/shared/filters"
import { ErrorState } from "@/components/shared/error-state"
import { WorkflowList } from "@/components/workflows/workflow-list"
import { StartRequestMenu } from "@/components/workflows/start-request-menu"
import { requirePermission } from "@/lib/rbac/guard"
import { getWorkflowCatalog, listWorkflowRequests } from "@/lib/integrations/fuel-card-partner"

export const dynamic = "force-dynamic"

const SCOPES = [
  { label: "My tasks", value: "tasks" },
  { label: "In progress", value: "open" },
  { label: "Completed", value: "closed" },
  { label: "Started by me", value: "mine" },
  { label: "Processes", value: "processes" },
]

const EMPTY: Record<string, [string, string]> = {
  tasks: ["Nothing waiting for you", "Requests appear here when a step is assigned to your role."],
  open: ["No requests in progress", "Start a request, or wait for JPL to raise one."],
  closed: ["No completed requests", "Finished and cancelled requests are listed here."],
  mine: ["You have not started any requests", "Requests you start are listed here."],
}

export default async function WorkflowsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requirePermission("workflows:view")
  const actor = user.email as string
  const raw = await searchParams
  const scope = SCOPES.some((s) => s.value === raw.scope) ? raw.scope! : "tasks"
  let catalog, rows
  try {
    catalog = await getWorkflowCatalog(actor)
    const code = catalog.some((w) => w.code === raw.code) ? raw.code : undefined
    rows =
      scope === "processes"
        ? []
        : await listWorkflowRequests(actor, {
            code,
            search: raw.search || undefined,
            scope: scope === "tasks" ? "tasks" : scope === "mine" ? "mine" : "all",
            status: scope === "open" ? "open" : scope === "closed" ? "closed" : undefined,
          })
  } catch (error) {
    return (
      <div>
        <PageHeader title="Workflows" />
        <ErrorState title="Workflows are unavailable" description={error instanceof Error ? error.message : "The JPL ERP could not be reached."} />
      </div>
    )
  }
  const startable = catalog.filter((w) => w.canCreate)

  return (
    <div>
      <PageHeader
        title="Workflows"
        description="OMC Portal Workflows agreed with JPL: onboarding, stations, dealers, POS, deactivation, deposits and EPRA prices. OMC steps are done here; JPL steps happen in the JPL ERP and show up live."
        actions={<StartRequestMenu workflows={startable.map((w) => ({ code: w.code, label: w.label, description: w.description }))} />}
      />
      <QueryTabs param="scope" tabs={SCOPES} />
      {scope !== "processes" ? (
        <>
          <FilterBar>
            <SearchFilter placeholder="Search by request or name…" />
            <SelectFilter param="code" placeholder="All workflows" options={catalog.map((w) => ({ value: w.code, label: w.label }))} />
          </FilterBar>
          <WorkflowList rows={rows} emptyTitle={EMPTY[scope][0]} emptyDescription={EMPTY[scope][1]} />
        </>
      ) : (
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {catalog.map((w) => (
          <div key={w.code} className="flex flex-col rounded-2xl border border-[#EEF0F8] bg-white p-5 shadow-[0_2px_12px_rgba(18,38,170,0.04)]">
            <p className="font-semibold text-[#0B0B33]">{w.label}</p>
            <p className="mt-1 flex-1 text-sm text-[#6A6C8C]">{w.description}</p>
            <p className="mt-3 text-xs text-[#9A9DB8]">{w.states.filter((s) => !s.terminal && !s.branch).length} steps · {w.lanes.join(" → ")}</p>
            <div className="mt-3 flex gap-3 text-sm font-medium">
              <Link href={`/workflows?scope=open&code=${w.code}`} className="text-[#1226AA] hover:underline">View requests</Link>
              {startable.includes(w) && <Link href={`/workflows/new/${w.code}`} className="text-[#1226AA] hover:underline">Start a request</Link>}
            </div>
          </div>
        ))}
      </div>
      )}
    </div>
  )
}
