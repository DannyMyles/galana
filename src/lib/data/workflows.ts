import { getGalanaCustomers, getWorkflowCatalog, listDealers, listFuelProducts, listStations, type WorkflowDefinition } from "@/lib/integrations/fuel-card-partner"

/**
 * Frappe doctypes the portal links into. A workflow is found by the doctype it runs on; its code,
 * states, lanes and fields all come from the Workflow record in Frappe (getWorkflowCatalog).
 */
export const WORKFLOW_DOCTYPES = {
  stationCreation: "Galana Station Request",
  dealerCreation: "Galana Dealer Request",
  stationDeactivation: "Galana Station Deactivation",
  walletDeposit: "Galana Top Up Request",
  epraUpdate: "Galana EPRA Price Update",
} as const

/**
 * Portal sections that list workflow requests, as in Frappe where a doctype's records live in its own module.
 * Which workflow belongs to which section is set in Frappe (Workflow › Portal Area); a workflow with no area,
 * or one the portal has no section for, is still reachable from Tasks.
 */
export const WORKFLOW_AREAS = [
  { key: "stations", label: "Station requests", href: "/stations/requests", navHref: "/stations" },
  { key: "funding", label: "Funding Wallet", href: "/funding-wallet", navHref: "/funding-wallet" },
  { key: "fuelings", label: "Fuelings", href: "/stations/fuelings", navHref: "/stations" },
] as const

export const TASKS_HREF = "/workflows"

export function areaOf(workflow: Pick<WorkflowDefinition, "portalArea">) {
  return WORKFLOW_AREAS.find((a) => a.key === workflow.portalArea) ?? null
}

/** The list a request belongs to (its "back" link). */
export function areaForWorkflow(workflow: Pick<WorkflowDefinition, "portalArea">): { label: string; href: string } {
  const area = areaOf(workflow)
  return area ? { label: area.label, href: area.href } : { label: "Tasks", href: TASKS_HREF }
}

export async function getWorkflowForDoctype(actor: string, doctype: string): Promise<WorkflowDefinition | null> {
  const catalog = await getWorkflowCatalog(actor).catch(() => [])
  return catalog.find((w) => w.doctype === doctype) ?? null
}

/** Start link for a workflow, or null when the user cannot start it (or Frappe has none for the doctype). */
export async function startHref(actor: string, doctype: string, query = ""): Promise<string | null> {
  const w = await getWorkflowForDoctype(actor, doctype)
  return w?.canCreate ? `/workflows/new/${w.code}${query}` : null
}

/**
 * Start link for a workflow about one record (e.g. deactivating a station), or null when the user cannot start it
 * or Frappe's link filter on that field excludes the record. The record is passed as ?<fieldname>=<id>.
 */
export async function startForRecord(actor: string, doctype: string, linkedDoctype: string) {
  const w = await getWorkflowForDoctype(actor, doctype)
  const field = w?.createFields.find((f) => f.fieldtype === "Link" && f.options === linkedDoctype)
  if (!w?.canCreate || !field) return null
  const allowed = field.allowedValues ? new Set(field.allowedValues) : null
  return {
    href: (id: string) => `/workflows/new/${w.code}?${field.fieldname}=${encodeURIComponent(id)}`,
    allows: (id: string) => !allowed || allowed.has(id),
    allowedValues: field.allowedValues ?? null,
    fieldname: field.fieldname,
    code: w.code,
  }
}

/** Frappe doctypes of the records the portal lists itself (stations, dealers…), which workflow Link fields point to. */
export const RECORD_DOCTYPES = {
  station: "Galana Station",
  dealer: "Galana Dealer",
  product: "Item",
  customer: "Customer",
} as const

/** Which workflow creates records of a linked doctype (e.g. dealers come from Dealer Creation). */
const CREATED_BY_WORKFLOW: Record<string, string> = {
  [RECORD_DOCTYPES.dealer]: WORKFLOW_DOCTYPES.dealerCreation,
  [RECORD_DOCTYPES.station]: WORKFLOW_DOCTYPES.stationCreation,
}

/** Link-field doctype → "start a request that creates one" link and label, for workflows this user may start. */
export type CreateLinks = Record<string, { href: string; label: string }>

export async function getCreateLinks(actor: string, fields: { fieldtype: string; options: string | null }[]): Promise<CreateLinks> {
  const linked = new Set(fields.filter((f) => f.fieldtype === "Link" && f.options && CREATED_BY_WORKFLOW[f.options]).map((f) => f.options as string))
  const catalog = linked.size ? await getWorkflowCatalog(actor).catch(() => []) : []
  const out: CreateLinks = {}
  for (const doctype of linked) {
    const w = catalog.find((x) => x.doctype === CREATED_BY_WORKFLOW[doctype])
    if (w?.canCreate) out[doctype] = { href: `/workflows/new/${w.code}`, label: `New ${w.label} request` }
  }
  return out
}

export type LinkOption = { value: string; label: string }
/** Options for Link fields in workflow forms, keyed by the Frappe doctype the field links to. */
export type LinkOptions = Record<string, LinkOption[]>

async function listAllStations() {
  const first = await listStations({ page: 0 })
  if (first.totalRows <= first.rows.length) return first.rows
  return (await listStations({ page: 0, pageSize: first.totalRows })).rows
}

export async function getWorkflowLinkOptions(): Promise<LinkOptions> {
  const [dealers, stations, products, customers] = await Promise.all([
    listDealers().catch(() => []),
    listAllStations().catch(() => []),
    listFuelProducts().catch(() => []),
    getGalanaCustomers().catch(() => []),
  ])
  return {
    [RECORD_DOCTYPES.dealer]: dealers.map((d) => ({ value: d.id, label: d.name })),
    [RECORD_DOCTYPES.station]: stations.map((s) => ({ value: s.id, label: `${s.name} (${s.code})${s.status !== "ACTIVE" ? ` · ${s.status.toLowerCase()}` : ""}` })),
    [RECORD_DOCTYPES.product]: products.map((p) => ({ value: p.id, label: p.name })),
    [RECORD_DOCTYPES.customer]: customers.map((c) => ({ value: c, label: c })),
  }
}
