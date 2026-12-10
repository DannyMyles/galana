"use client"

import type { ColumnDef } from "@tanstack/react-table"
import { Eye } from "@/components/icons"
import { DataTable, actionsColumn } from "@/components/shared/data-table"
import { DateTimeDisplay } from "@/components/shared/date-time-display"
import { RowActions } from "@/components/shared/row-actions"
import { WaitingOnChip, WorkflowStateBadge } from "@/components/workflows/workflow-state-badge"
import type { WorkflowRequestRow } from "@/lib/integrations/fuel-card-partner"

export function WorkflowList({ rows, emptyTitle, emptyDescription }: { rows: WorkflowRequestRow[]; emptyTitle: string; emptyDescription: string }) {
  const href = (r: WorkflowRequestRow) => `/workflows/${r.code}/${encodeURIComponent(r.id)}`
  const columns: ColumnDef<WorkflowRequestRow>[] = [
    {
      header: "Request",
      cell: ({ row }) => (
        <a href={href(row.original)} className="block">
          <p className="font-semibold text-[#0B0B33]">{row.original.title}</p>
          <p className="text-xs text-muted-foreground">{row.original.id} · {row.original.workflow}</p>
        </a>
      ),
    },
    {
      header: "Status",
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <WorkflowStateBadge state={row.original.state} style={row.original.style} />
          {row.original.canAct && <span className="rounded-md bg-[#EB2239] px-1.5 py-0.5 text-[10px] font-semibold text-white">YOUR TURN</span>}
        </div>
      ),
    },
    { header: "Waiting on", cell: ({ row }) => <WaitingOnChip waitingOn={row.original.waitingOn} lane={row.original.lane} /> },
    { header: "Started by", cell: ({ row }) => row.original.startedByName },
    { header: "Updated", cell: ({ row }) => <DateTimeDisplay value={row.original.updatedAt} /> },
    actionsColumn<WorkflowRequestRow>((r) => <RowActions actions={[{ label: "Open request", icon: Eye, href: href(r) }]} />),
  ]
  return <DataTable columns={columns} data={rows} emptyTitle={emptyTitle} emptyDescription={emptyDescription} />
}
