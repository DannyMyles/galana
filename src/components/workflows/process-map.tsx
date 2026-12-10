import { CheckCircle2 } from "@/components/icons"
import { cn } from "@/lib/utils"
import type { WorkflowDefinition, WorkflowRequestDetail } from "@/lib/integrations/fuel-card-partner"

/**
 * The flow as signed off (OMC Portal Workflows v1.0): every step with the lane that owns it.
 * A step is "done" once the request has been in it and moved on (Frappe records each state on the timeline).
 */
export function ProcessMap({ definition, request }: { definition: WorkflowDefinition; request?: WorkflowRequestDetail }) {
  const visited = new Set(request?.timeline.filter((t) => t.type === "Workflow").map((t) => t.text) ?? [])
  if (request) visited.add(definition.states[0].state)
  const steps = definition.states.filter((s) => !s.terminal || s.state === request?.state || s.style === "Success")

  return (
    <ol className="relative grid gap-0">
      {steps.map((s, i) => {
        const current = request?.state === s.state
        const done = !current && visited.has(s.state)
        const last = i === steps.length - 1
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
              <p className="text-xs text-[#6A6C8C]">
                {s.waitingOn && <span className={cn("mr-1.5 rounded px-1 font-semibold", s.waitingOn === "OMC" ? "text-[#1226AA]" : "text-[#0B0B33]")}>{s.waitingOn}</span>}
                {s.lane}
              </p>
              {current && s.note && <p className="mt-1 text-xs text-[#3B3E63]">{s.note}</p>}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
