import { DateTimeDisplay } from "@/components/shared/date-time-display"
import type { WorkflowTimelineEntry } from "@/lib/integrations/fuel-card-partner"

const VERB: Record<string, string> = { Created: "", Workflow: "Moved to", Comment: "", Info: "" }

export function WorkflowTimeline({ entries }: { entries: WorkflowTimelineEntry[] }) {
  return (
    <ol className="grid gap-3">
      {[...entries].reverse().map((e, i) => (
        <li key={i} className="flex gap-3 text-sm">
          <span className={`mt-1.5 size-2 shrink-0 rounded-full ${e.type === "Workflow" ? "bg-[#1226AA]" : e.type === "Comment" ? "bg-[#F75B8C]" : "bg-[#9A9DB8]"}`} />
          <div className="min-w-0">
            <p className="text-[#0B0B33]">
              {VERB[e.type] ? <span className="text-[#6A6C8C]">{VERB[e.type]} </span> : null}
              <span className={e.type === "Workflow" ? "font-semibold" : ""}>{e.text}</span>
            </p>
            <p className="text-xs text-[#6A6C8C]">
              {e.byName} · <DateTimeDisplay value={e.at} />
            </p>
          </div>
        </li>
      ))}
    </ol>
  )
}
