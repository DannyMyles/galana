import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

/** Frappe "Workflow State" styles -> portal colours. */
const STYLE: Record<string, string> = {
  Primary: "bg-[#F5C400]/20 text-[#8A6A00]",
  Info: "bg-[#1226AA]/10 text-[#1226AA]",
  Warning: "bg-[#F75B8C]/15 text-[#C4275F]",
  Success: "bg-[#0AC6A2]/15 text-[#068A70]",
  Danger: "bg-slate-100 text-slate-500",
}

export function WorkflowStateBadge({ state, style, className }: { state: string; style?: string; className?: string }) {
  return (
    <Badge variant="outline" className={cn("border-transparent px-2.5 font-medium", STYLE[style ?? "Primary"] ?? STYLE.Primary, className)}>
      {state}
    </Badge>
  )
}

export function WaitingOnChip({ waitingOn, lane }: { waitingOn: "OMC" | "JPL" | null; lane: string | null }) {
  if (!waitingOn) return <span className="text-xs text-[#6A6C8C]">Finished</span>
  return (
    <span className="inline-flex items-center gap-1.5 text-xs">
      <span className={cn("rounded-md px-1.5 py-0.5 font-semibold", waitingOn === "OMC" ? "bg-[#1226AA] text-white" : "bg-[#0B0B33]/10 text-[#0B0B33]")}>{waitingOn}</span>
      <span className="text-[#3B3E63]">{lane}</span>
    </span>
  )
}
