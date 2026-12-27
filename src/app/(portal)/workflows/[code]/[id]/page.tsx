import Link from "next/link"
import { notFound } from "next/navigation"
import { Route } from "@/components/icons"
import { DetailPage, DetailSection } from "@/components/shared/detail"
import { RecordUnavailable } from "@/components/shared/record-unavailable"
import { DateDisplay, DateTimeDisplay } from "@/components/shared/date-time-display"
import { MoneyDisplay } from "@/components/shared/money-display"
import { WorkflowActions } from "@/components/workflows/workflow-actions"
import { WorkflowTimeline } from "@/components/workflows/workflow-timeline"
import { DueChip, WaitingOnChip, WorkflowStateBadge } from "@/components/workflows/workflow-state-badge"
import { requirePermission } from "@/lib/rbac/guard"
import { areaForWorkflow, getWorkflowLinkOptions } from "@/lib/data/workflows"
import { routeParam } from "@/lib/route-param"
import {
  getWorkflowCatalog,
  getWorkflowRequest,
  markWorkflowNotificationsRead,
  type WorkflowDefinition,
  type WorkflowRequestDetail,
} from "@/lib/integrations/fuel-card-partner"

export const dynamic = "force-dynamic"

// Framework and housekeeping fields never shown as request details.
const SKIP = new Set([
  "name", "owner", "creation", "modified", "modified_by", "docstatus", "idx", "doctype", "workflow_state", "status",
  "naming_series", "amended_from", "_user_tags", "_comments", "_assign", "_liked_by", "_seen",
])

// Portal pages for Frappe records a Link field can point at. Workflow requests are added from the catalog.
const RECORD_PAGES: Record<string, string> = {
  "Galana Station": "/stations",
  "Galana Dealer": "/stations/dealers",
  "POS Device Management": "/stations/pos-devices",
}

function linkFor(meta: { fieldtype: string; options: string | null }, value: string, catalog: WorkflowDefinition[]) {
  if (meta.fieldtype !== "Link" || !meta.options) return null
  const workflow = catalog.find((w) => w.doctype === meta.options)
  if (workflow) return `/workflows/${workflow.code}/${encodeURIComponent(value)}`
  return RECORD_PAGES[meta.options] ? `${RECORD_PAGES[meta.options]}/${encodeURIComponent(value)}` : null
}

function FieldValue({ meta, value, catalog }: { meta: { fieldtype: string; options: string | null; optionLabels?: Record<string, string> | null }; value: unknown; catalog: WorkflowDefinition[] }) {
  const v = String(value)
  const type = meta.fieldtype
  // Coded choices (e.g. COCO) show the label the doctype gives them.
  if (meta.optionLabels?.[v]) return <span>{meta.optionLabels[v]}</span>
  const href = linkFor(meta, v, catalog)
  if (href) return <Link href={href} className="text-[#1226AA] hover:underline">{v}</Link>
  if (type === "Currency") return <MoneyDisplay amount={Number(value)} />
  if (type === "Date") return <DateDisplay value={v} />
  if (type === "Datetime") return <DateTimeDisplay value={v} />
  if (type === "Check") return <>{value ? "Yes" : "No"}</>
  // Files are private in the ERP (opened from the request there); the portal shows which file is attached.
  if (type === "Attach") return <span>{v.split("/").pop()}</span>
  return <span className="whitespace-pre-line">{v}</span>
}

function Details({ request, catalog }: { request: WorkflowRequestDetail; catalog: WorkflowDefinition[] }) {
  const entries = Object.entries(request.fields).filter(([name, meta]) => {
    const v = request.data[name]
    return !SKIP.has(name) && !name.startsWith("otp") && meta.fieldtype !== "Table" && v !== null && v !== undefined && v !== "" && !(meta.fieldtype === "Check" && !v)
  })
  const tables = Object.entries(request.fields).filter(([name, meta]) => meta.fieldtype === "Table" && Array.isArray(request.data[name]) && (request.data[name] as unknown[]).length)
  return (
    <>
      <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
        {entries.map(([name, meta]) => (
          <div key={name} className="min-w-0">
            <dt className="text-xs font-medium uppercase tracking-wide text-[#6A6C8C]">{meta.label}</dt>
            <dd className="mt-1 break-words text-sm font-medium text-[#0B0B33]"><FieldValue meta={meta} value={request.data[name]} catalog={catalog} /></dd>
          </div>
        ))}
      </dl>
      {tables.map(([name, meta]) => {
        const rows = request.data[name] as Record<string, unknown>[]
        const columns = (request.tables?.[name] ?? []).filter((c) => rows.some((r) => r[c.fieldname] !== null && r[c.fieldname] !== undefined && r[c.fieldname] !== ""))
        // A link column with a "<field>_name" companion (e.g. product + product_name) shows the name, code underneath.
        const named = new Set(columns.filter((c) => columns.some((x) => x.fieldname === `${c.fieldname}_name`)).map((c) => c.fieldname))
        const shown = columns.filter((c) => !named.has(c.fieldname.replace(/_name$/, "")) || !c.fieldname.endsWith("_name"))
        const cell = (c: { fieldname: string; fieldtype: string; optionLabels?: Record<string, string> | null }, r: Record<string, unknown>) => {
          const v = r[c.fieldname]
          if (v === null || v === undefined || v === "") return "—"
          if (c.optionLabels?.[String(v)]) return c.optionLabels[String(v)]
          if (named.has(c.fieldname)) return (<><span>{String(r[`${c.fieldname}_name`] ?? v)}</span><span className="block text-xs text-[#6A6C8C]">{String(v)}</span></>)
          if (c.fieldtype === "Currency") return <MoneyDisplay amount={Number(v)} />
          if (c.fieldtype === "Check") return v ? "Yes" : "No"
          if (c.fieldtype === "Date") return <DateDisplay value={String(v)} />
          if (c.fieldtype === "Datetime") return <DateTimeDisplay value={String(v)} />
          return String(v)
        }
        return (
          <div key={name} className="mt-6">
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-[#6A6C8C]">{meta.label}</p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-[#6A6C8C]">{shown.map((c) => <th key={c.fieldname} className={`pr-4 pb-2 font-medium ${c.fieldtype === "Currency" ? "text-right" : ""}`}>{named.has(c.fieldname) ? (columns.find((x) => x.fieldname === `${c.fieldname}_name`)?.label ?? c.label) : c.label}</th>)}</tr></thead>
                <tbody className="divide-y divide-[#EEF0F8]">
                  {rows.map((r, i) => <tr key={i}>{shown.map((c) => <td key={c.fieldname} className={`py-2 pr-4 align-top ${c.fieldtype === "Currency" ? "text-right" : ""}`}>{cell(c, r)}</td>)}</tr>)}
                </tbody>
              </table>
            </div>
          </div>
        )
      })}
    </>
  )
}

/**
 * When a request has just been sent back (the move into its current state came with a reason),
 * show who did it and why at the top, so people don't have to read the timeline.
 */
function SentBackBanner({ request }: { request: WorkflowRequestDetail }) {
  const entries = request.timeline
  const moves = entries.map((e, i) => (e.type === "Workflow" || e.type === "Created" ? i : -1)).filter((i) => i >= 0)
  const last = moves[moves.length - 1]
  if (last === undefined || entries[last].type !== "Workflow" || entries[last].text !== request.state) return null
  // The ERP records the reason just before the state change, so look between the previous move and now.
  const previous = moves[moves.length - 2] ?? -1
  const reason = entries.slice(previous + 1).reverse().find((e) => e.type === "Comment")
  if (!reason) return null
  const [action, ...rest] = reason.text.split(": ")
  return (
    <div className="rounded-2xl border border-[#F75B8C]/30 bg-[#F75B8C]/[0.07] px-5 py-4">
      <p className="text-sm font-semibold text-[#C4275F]">
        {action} by {reason.byName} · <DateTimeDisplay value={reason.at} />
      </p>
      <p className="mt-1 text-sm text-[#3B3E63]">{rest.join(": ") || reason.text}</p>
    </div>
  )
}

export default async function WorkflowRequestPage({ params, searchParams }: { params: Promise<{ code: string; id: string }>; searchParams: Promise<{ n?: string }> }) {
  const user = await requirePermission("workflows:view")
  const actor = user.email as string
  const { code, id } = await params
  const { n } = await searchParams
  const catalog = await getWorkflowCatalog(actor)
  const definition = catalog.find((w) => w.code === code)
  if (!definition) notFound()
  const c = definition.code
  const requestId = routeParam(id)

  if (n) await markWorkflowNotificationsRead(actor, n).catch(() => null)
  let request: WorkflowRequestDetail
  try {
    request = await getWorkflowRequest(actor, c, requestId)
  } catch (error) {
    const status = (error as { status?: number }).status
    if (status === 404) notFound()
    // Not allowed to see it (e.g. a station manager of another station): say why, not "page doesn't exist".
    if (status === 403) return <RecordUnavailable title={`${definition.label} ${requestId}`} message={error instanceof Error && error.message ? error.message : "You don't have access to this request."} />
    throw error
  }
  const links = request.actions.length ? await getWorkflowLinkOptions() : {}

  const area = areaForWorkflow(definition)
  const yourTurn = request.actions.length > 0

  return (
    <DetailPage
      backHref={area.href}
      backLabel={area.label}
      icon={Route}
      title={request.title}
      subtitle={<>{request.workflow} · {request.id} · started by {request.startedByName} on <DateDisplay value={request.createdAt} /></>}
      badge={<WorkflowStateBadge state={request.state} style={request.style} waitingOn={request.waitingOn} terminal={request.terminal} yourTurn={yourTurn} />}
      actions={yourTurn ? <WorkflowActions code={c} id={request.id} actions={request.actions} data={request.data} links={links} /> : undefined}
      main={
        <>
          <SentBackBanner request={request} />
          <div className="flex flex-col gap-2 rounded-2xl border border-[#EEF0F8] bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between" data-testid="workflow-status">
            <p className="text-sm text-[#3B3E63]">
              {request.terminal
                ? `This request is ${request.state.toLowerCase()}.`
                : yourTurn
                  ? <><span className="font-semibold text-[#0B0B33]">Your turn.</span> {request.note ?? "Choose a step from Actions."}</>
                  : request.waitingOn !== "OMC"
                    ? `With JPL (${request.lane}). They act in the JPL ERP; this page updates as soon as they do.`
                    : `With ${request.lane}. Nothing for you to do at this step.`}
            </p>
            {!request.terminal && (
              <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
                <WaitingOnChip waitingOn={request.waitingOn} lane={request.lane} />
                <DueChip dueAt={request.dueAt} dueAction={request.dueAction} />
              </div>
            )}
          </div>
          <DetailSection title="Details"><Details request={request} catalog={catalog} /></DetailSection>
          <DetailSection title="Activity">
            <WorkflowTimeline entries={request.timeline} />
          </DetailSection>
        </>
      }
    />
  )
}
