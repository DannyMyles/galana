import Link from "next/link"
import { PageHeader } from "@/components/shared/page-header"
import { FilterBar, SelectFilter, DateFilter } from "@/components/shared/filters"
import { ExportButton } from "@/components/shared/export-button"
import { ErrorState } from "@/components/shared/error-state"
import { MiniTable } from "@/components/shared/mini-table"
import { MoneyDisplay, LitresDisplay } from "@/components/shared/money-display"
import { DateTimeDisplay } from "@/components/shared/date-time-display"
import { WorkflowStateBadge } from "@/components/workflows/workflow-state-badge"
import { requirePermission } from "@/lib/rbac/guard"
import { listFuelings, type FuelingRow } from "@/lib/integrations/fuel-card-partner"

export const dynamic = "force-dynamic"

const STATUSES = [
  { value: "open", label: "In progress" },
  { value: "completed", label: "Completed" },
]

export default async function FuelingsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requirePermission("fuelings:view")
  const raw = await searchParams
  const status = raw.status === "open" || raw.status === "completed" ? raw.status : undefined
  let rows: FuelingRow[]
  try {
    rows = await listFuelings(user.email as string, { status, fromDate: raw.from, toDate: raw.to })
  } catch (error) {
    return (
      <div>
        <PageHeader title="Station Fuelings" />
        <ErrorState title="Fuelings are unavailable" description={error instanceof Error ? error.message : "The JPL ERP could not be reached."} />
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title="Station Fuelings"
        description="Each fuel card fueling at the pump: what was dispensed, any partial fulfilment, and the station's FMS / eTIMS references once completed."
        actions={<ExportButton dataset="fuelings" />}
      />
      <FilterBar>
        <SelectFilter param="status" placeholder="All fuelings" options={STATUSES} />
        <DateFilter />
      </FilterBar>
      <div className="rounded-xl border border-[#E4E7F2] bg-white p-4">
        <MiniTable<FuelingRow>
          rows={rows}
          empty="No fuelings for these filters."
          columns={[
            {
              header: "Fueling",
              cell: (f) => (
                <Link href={`/workflows/STATION_FUELING/${encodeURIComponent(f.name)}`} className="font-semibold text-[#1226AA] hover:underline">
                  {f.name}
                </Link>
              ),
            },
            { header: "Started", cell: (f) => (f.started_on ? <DateTimeDisplay value={f.started_on} /> : "—") },
            { header: "Station", cell: (f) => f.station_name ?? f.station },
            { header: "Vehicle", cell: (f) => f.vehicle_number ?? "—" },
            { header: "Customer", cell: (f) => `${f.customer ?? "—"}${f.customer_kind ? ` · ${f.customer_kind}` : ""}` },
            { header: "Litres", cell: (f) => (f.dispensed_volume ? <LitresDisplay litres={f.dispensed_volume} /> : "—") },
            { header: "Amount", cell: (f) => (f.dispensed_amount ? <MoneyDisplay amount={f.dispensed_amount} /> : "—") },
            { header: "FMS / eTIMS", cell: (f) => [f.fms_reference, f.etims_reference].filter(Boolean).join(" / ") || "—" },
            {
              header: "Status",
              cell: (f) => <WorkflowStateBadge state={f.workflow_state} terminal={!!f.completed_on} style={f.completed_on ? "Success" : undefined} />,
            },
            {
              header: "",
              cell: (f) =>
                f.completed_on ? (
                  <Link href={`/fuelings/${encodeURIComponent(f.name)}/receipt`} className="text-sm font-medium text-[#1226AA] hover:underline">
                    Receipt
                  </Link>
                ) : null,
            },
          ]}
        />
      </div>
    </div>
  )
}
