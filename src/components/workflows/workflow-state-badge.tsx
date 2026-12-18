"use client"

import { formatDistanceToNowStrict, isPast } from "date-fns"
import { Badge } from "@/components/ui/badge"
import { Clock } from "@/components/icons"
import { cn } from "@/lib/utils"
import { useTimeZone } from "@/components/shared/time-zone"
import { erpInstant } from "@/lib/erp-time"
import type { WorkflowStateInfo } from "@/lib/integrations/fuel-card-partner"

type Side = WorkflowStateInfo["waitingOn"]

/** Colour by meaning: your turn, waiting on the OMC, on JPL, on either, done, stopped. */
function tone({ yourTurn, waitingOn, terminal, style }: { yourTurn?: boolean; waitingOn?: Side; terminal?: boolean; style?: string }) {
  if (terminal) return style === "Success" ? "bg-[#0AC6A2]/15 text-[#068A70]" : "bg-slate-100 text-slate-500"
  if (yourTurn) return "bg-[#EB2239]/10 text-[#D01A2F]"
  if (waitingOn === "OMC") return "bg-[#1226AA]/10 text-[#1226AA]"
  if (waitingOn === "JPL") return "bg-[#F5C400]/20 text-[#8A6A00]"
  return "bg-[#7C3AED]/10 text-[#6D28D9]"
}

export function WorkflowStateBadge({
  state,
  style,
  waitingOn,
  terminal,
  yourTurn,
  className,
}: {
  state: string
  style?: string
  waitingOn?: Side
  terminal?: boolean
  yourTurn?: boolean
  className?: string
}) {
  return (
    <Badge variant="outline" className={cn("border-transparent px-2.5 font-medium", tone({ yourTurn, waitingOn, terminal, style }), className)}>
      {state}
    </Badge>
  )
}

const SIDE_STYLE: Record<string, string> = {
  OMC: "bg-[#1226AA] text-white",
  JPL: "bg-[#0B0B33]/10 text-[#0B0B33]",
  "OMC or JPL": "bg-[#7C3AED]/15 text-[#6D28D9]",
}

export function WaitingOnChip({ waitingOn, lane }: { waitingOn: Side; lane: string | null }) {
  if (!waitingOn) return <span className="text-xs text-[#6A6C8C]">Finished</span>
  return (
    <span className="inline-flex items-center gap-1.5 text-xs">
      <span className={cn("rounded-md px-1.5 py-0.5 font-semibold whitespace-nowrap", SIDE_STYLE[waitingOn])}>{waitingOn}</span>
      <span className="text-[#3B3E63]">{lane}</span>
    </span>
  )
}

/** "Auto-approves in 23 hours" / "Deactivate Station overdue": the state's automatic step (Workflow record timer). */
export function DueChip({ dueAt, dueAction, className }: { dueAt: string | null; dueAction: string | null; className?: string }) {
  const timeZone = useTimeZone()
  if (!dueAt || !dueAction) return null
  // dueAt is the ERP's wall-clock time (no zone): read it in the ERP's zone, not the server's (UTC).
  const when = erpInstant(dueAt, timeZone)
  if (Number.isNaN(when.getTime())) return null
  const overdue = isPast(when)
  const verb = dueAction.toLowerCase() === "approve" ? "Auto-approves" : `${dueAction} (automatic)`
  return (
    <span
      title={when.toLocaleString("en-GB", timeZone ? { timeZone } : undefined)}
      // "in 20 hours" is worked out from the current time, which moves on between the server and the browser.
      suppressHydrationWarning
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap",
        overdue ? "bg-[#EB2239]/10 text-[#D01A2F]" : "bg-[#F6F7FB] text-[#3B3E63]",
        className,
      )}
    >
      <Clock className="size-3.5" />
      {overdue ? `${verb}: due now` : `${verb} in ${formatDistanceToNowStrict(when)}`}
    </span>
  )
}
