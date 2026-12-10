import Link from "next/link"
import { notFound } from "next/navigation"
import { Route } from "@/components/icons"
import { DetailPage, DetailSection } from "@/components/shared/detail"
import { DateDisplay, DateTimeDisplay } from "@/components/shared/date-time-display"
import { MoneyDisplay } from "@/components/shared/money-display"
import { ProcessMap } from "@/components/workflows/process-map"
import { WorkflowActions } from "@/components/workflows/workflow-actions"
import { WorkflowTimeline } from "@/components/workflows/workflow-timeline"
import { WaitingOnChip, WorkflowStateBadge } from "@/components/workflows/workflow-state-badge"
import { requirePermission } from "@/lib/rbac/guard"
import { getWorkflowLinkOptions } from "@/lib/data/workflows"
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

function FieldValue({ meta, value, catalog }: { meta: { fieldtype: string; options: string | null }; value: unknown; catalog: WorkflowDefinition[] }) {
  const v = String(value)
  const type = meta.fieldtype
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
        const cols = Object.keys(rows[0]).filter((k) => k !== "user" || rows.some((r) => r.user))
        return (
          <div key={name} className="mt-6">
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-[#6A6C8C]">{meta.label}</p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-[#6A6C8C]">{cols.map((c) => <th key={c} className="pr-4 pb-2 font-medium">{c.replace(/_/g, " ")}</th>)}</tr></thead>
                <tbody className="divide-y divide-[#EEF0F8]">
                  {rows.map((r, i) => <tr key={i}>{cols.map((c) => <td key={c} className="py-2 pr-4">{String(r[c] ?? "—")}</td>)}</tr>)}
                </tbody>
              </table>
            </div>
          </div>
        )
      })}
    </>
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
  const requestId = decodeURIComponent(id)

  if (n) await markWorkflowNotificationsRead(actor, n).catch(() => null)
  let request: WorkflowRequestDetail
  try {
    request = await getWorkflowRequest(actor, c, requestId)
  } catch (error) {
    const status = (error as { status?: number }).status
    if (status === 404 || status === 403) notFound()
    throw error
  }
  const links = request.actions.length ? await getWorkflowLinkOptions() : {}

  return (
    <DetailPage
      backHref="/workflows"
      backLabel="Workflows"
      icon={Route}
      title={request.title}
      subtitle={<>{request.workflow} · {request.id} · started by {request.startedByName} on <DateDisplay value={request.createdAt} /></>}
      badge={<WorkflowStateBadge state={request.state} style={request.style} />}
      main={
        <>
          <DetailSection
            title={request.terminal ? "Finished" : request.actions.length ? "Your action" : "Waiting"}
            description={request.terminal ? undefined : request.note ?? undefined}
            actions={<WaitingOnChip waitingOn={request.waitingOn} lane={request.lane} />}
          >
            {request.actions.length ? (
              <WorkflowActions code={c} id={request.id} actions={request.actions} data={request.data} links={links} />
            ) : (
              <p className="text-sm text-[#3B3E63]">
                {request.terminal
                  ? `This request is ${request.state.toLowerCase()}.`
                  : request.waitingOn === "JPL"
                    ? `With JPL (${request.lane}). They act in the JPL ERP; this page updates as soon as they do.`
                    : `With ${request.lane}. Nothing for you to do at this step.`}
              </p>
            )}
          </DetailSection>
          <DetailSection title="Details"><Details request={request} catalog={catalog} /></DetailSection>
          <DetailSection title="Timeline" description="Every step, decision and reason, from Frappe">
            <WorkflowTimeline entries={request.timeline} />
          </DetailSection>
        </>
      }
      aside={
        <DetailSection title="Process" description={definition.description}>
          <ProcessMap definition={definition} request={request} />
        </DetailSection>
      }
    />
  )
}
