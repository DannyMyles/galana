"use client"

import { useState } from "react"
import Link from "next/link"
import type { ColumnDef } from "@tanstack/react-table"
import { formatDistanceToNowStrict } from "date-fns"
import { useTimeZone } from "@/components/shared/time-zone"
import { erpInstant } from "@/lib/erp-time"
import { Eye } from "@/components/icons"
import { DataTable, actionsColumn } from "@/components/shared/data-table"
import { RowActions } from "@/components/shared/row-actions"
import { DueChip, WaitingOnChip, WorkflowStateBadge } from "@/components/workflows/workflow-state-badge"
import type { WorkflowRequestRow } from "@/lib/integrations/fuel-card-partner"

const PAGE_SIZE = 20

function Ago({ value }: { value: string }) {
  const timeZone = useTimeZone()
  // The ERP's wall-clock time (no zone): read it in the ERP's zone, not the server's (UTC).
  const date = erpInstant(value, timeZone)
  if (Number.isNaN(date.getTime())) return <span>{value}</span>
  // "3 hours ago" is worked out from the current time, which moves on between the server and the browser.
  return (
    <span title={date.toLocaleString("en-GB", timeZone ? { timeZone } : undefined)} suppressHydrationWarning>
      {formatDistanceToNowStrict(date, { addSuffix: true })}
    </span>
  )
}

export function WorkflowList({ rows, emptyTitle, emptyDescription }: { rows: WorkflowRequestRow[]; emptyTitle: string; emptyDescription: string }) {
  const [page, setPage] = useState(0)
  const href = (r: WorkflowRequestRow) => `/workflows/${r.code}/${encodeURIComponent(r.id)}`
  const columns: ColumnDef<WorkflowRequestRow>[] = [
    {
      header: "Request",
      cell: ({ row }) => (
        <Link href={href(row.original)} className="block">
          <p className="font-semibold text-[#0B0B33]">{row.original.title}</p>
          <p className="text-xs text-muted-foreground">{row.original.id} · {row.original.workflow}</p>
        </Link>
      ),
    },
    {
      header: "Status",
      cell: ({ row }) => (
        <div className="flex flex-col items-start gap-1">
          <WorkflowStateBadge
            state={row.original.state}
            style={row.original.style}
            waitingOn={row.original.waitingOn}
            terminal={row.original.terminal}
            yourTurn={row.original.canAct}
          />
          {row.original.canAct && <span className="text-[10px] font-semibold tracking-wide text-[#D01A2F] uppercase">Your turn</span>}
        </div>
      ),
    },
    {
      header: "Waiting on",
      cell: ({ row }) => (
        <div className="flex flex-col items-start gap-1">
          <WaitingOnChip waitingOn={row.original.waitingOn} lane={row.original.lane} />
          <DueChip dueAt={row.original.dueAt} dueAction={row.original.dueAction} />
        </div>
      ),
    },
    { header: "Started by", cell: ({ row }) => row.original.startedByName },
    { header: "Updated", cell: ({ row }) => <Ago value={row.original.updatedAt} /> },
    actionsColumn<WorkflowRequestRow>((r) => <RowActions actions={[{ label: "Open request", icon: Eye, href: href(r) }]} />),
  ]
  const pageRows = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
  const pagination = rows.length > PAGE_SIZE ? { pageIndex: page, pageSize: PAGE_SIZE, totalRows: rows.length, onPageChange: setPage } : undefined
  return (
    <>
      {/* Phones: one card per request. */}
      <div className="grid gap-3 md:hidden">
        {pageRows.length === 0 && (
          <div className="rounded-2xl border border-dashed border-[#D5D8EA] px-4 py-8 text-center">
            <p className="font-medium text-[#0B0B33]">{emptyTitle}</p>
            <p className="mt-1 text-sm text-[#6A6C8C]">{emptyDescription}</p>
          </div>
        )}
        {pageRows.map((r) => (
          <Link key={`${r.code}-${r.id}`} href={href(r)} className="grid gap-2 rounded-2xl border border-[#EEF0F8] bg-white p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-semibold text-[#0B0B33]">{r.title}</p>
                <p className="text-xs text-muted-foreground">{r.id} · {r.workflow}</p>
              </div>
              {r.canAct && <span className="shrink-0 text-[10px] font-semibold tracking-wide text-[#D01A2F] uppercase">Your turn</span>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <WorkflowStateBadge state={r.state} style={r.style} waitingOn={r.waitingOn} terminal={r.terminal} yourTurn={r.canAct} />
              <DueChip dueAt={r.dueAt} dueAction={r.dueAction} />
            </div>
            <div className="flex items-center justify-between gap-2 text-xs text-[#6A6C8C]">
              <WaitingOnChip waitingOn={r.waitingOn} lane={r.lane} />
              <Ago value={r.updatedAt} />
            </div>
          </Link>
        ))}
        {pagination && (
          <div className="flex items-center justify-between text-sm">
            <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Previous</button>
            <span className="text-[#6A6C8C]">Page {page + 1} of {Math.ceil(rows.length / PAGE_SIZE)}</span>
            <button type="button" disabled={(page + 1) * PAGE_SIZE >= rows.length} onClick={() => setPage(page + 1)} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Next</button>
          </div>
        )}
      </div>
      {/* Tablets and up: the table. */}
      <div className="hidden md:block">
        <DataTable columns={columns} data={pageRows} emptyTitle={emptyTitle} emptyDescription={emptyDescription} pagination={pagination} />
      </div>
    </>
  )
}
