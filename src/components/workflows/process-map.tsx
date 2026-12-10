import { CheckCircle2 } from "@/components/icons"
import { cn } from "@/lib/utils"
import type { WorkflowDefinition, WorkflowRequestDetail, WorkflowStateInfo } from "@/lib/integrations/fuel-card-partner"

const SIDE: Record<string, string> = { OMC: "text-[#1226AA]", JPL: "text-[#0B0B33]", "OMC or JPL": "text-[#6D28D9]" }

function SideLabel({ s }: { s: WorkflowStateInfo }) {
  return (
    <p className="text-xs text-[#6A6C8C]">
      {s.waitingOn && <span className={cn("mr-1.5 font-semibold", SIDE[s.waitingOn])}>{s.waitingOn}</span>}
      {s.lane}
    </p>
  )
}

/**
 * The flow as configured in the ERP: the main path step by step, with each step's lane.
 * Side paths a request can be sent back to (Returned, Escalated...) are listed under it.
 * A step is "done" once the request has been in it and moved on (the ERP records each state on the timeline).
 */
export function ProcessMap({ definition, request }: { definition: WorkflowDefinition; request?: WorkflowRequestDetail }) {
  const visited = new Set(request?.timeline.filter((t) => t.type === "Workflow").map((t) => t.text) ?? [])
  if (request) visited.add(definition.states[0].state)
  const main = definition.states.filter((s) => !s.branch && (!s.terminal || s.style === "Success" || s.state === request?.state))
  const branches = definition.states.filter((s) => s.branch)

  return (
    <div className="grid gap-4">
      <ol className="relative grid gap-0">
        {main.map((s, i) => {
          const current = request?.state === s.state
          const done = !current && visited.has(s.state)
          const last = i === main.length - 1
          return (
            <li key={s.state} className="relative flex gap-3 pb-4">
              {!last && <span className={cn("absolute top-6 left-[11px] h-[calc(100%-1.25rem)] w-px", done ? "bg-[#0AC6A2]" : "bg-[#E4E7F2]")} />}
              <span
                className={cn(
                  "relative z-10 mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold",
                  current && "border-[#1226AA] bg-[#1226AA] text-white",
                  done && "border-[#0AC6A2] bg-[#0AC6A2] text-white",
                  !current && !done && "border-[#D5D8EA] bg-white text-[#9A9DB8]",
                )}
              >
                {done ? <CheckCircle2 className="size-4" /> : i + 1}
              </span>
              <div className="min-w-0">
                <p className={cn("text-sm", current ? "font-semibold text-[#0B0B33]" : done ? "text-[#3B3E63]" : "text-[#6A6C8C]")}>{s.state}</p>
                <SideLabel s={s} />
                {current && s.note && <p className="mt-1 text-xs text-[#3B3E63]">{s.note}</p>}
              </div>
            </li>
          )
        })}
      </ol>
      {branches.length > 0 && (
        <div className="rounded-xl bg-[#F6F7FB] px-3 py-2.5">
          <p className="mb-1 text-xs font-medium text-[#6A6C8C]">Can be sent back to</p>
          <ul className="grid gap-1">
            {branches.map((s) => (
              <li key={s.state} className={cn("text-xs", request?.state === s.state ? "font-semibold text-[#C4275F]" : "text-[#3B3E63]")}>
                {s.state}
                <span className="text-[#6A6C8C]"> · {s.lane}</span>
                {request?.state === s.state && <span> (it is here now)</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
