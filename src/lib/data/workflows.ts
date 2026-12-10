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

export async function getWorkflowForDoctype(actor: string, doctype: string): Promise<WorkflowDefinition | null> {
  const catalog = await getWorkflowCatalog(actor).catch(() => [])
  return catalog.find((w) => w.doctype === doctype) ?? null
}

/** Start link for a workflow, or null when the user cannot start it (or Frappe has none for the doctype). */
export async function startHref(actor: string, doctype: string, query = ""): Promise<string | null> {
  const w = await getWorkflowForDoctype(actor, doctype)
  return w?.canCreate ? `/workflows/new/${w.code}${query}` : null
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
    "Galana Dealer": dealers.map((d) => ({ value: d.id, label: d.name })),
    "Galana Station": stations.map((s) => ({ value: s.id, label: `${s.name} (${s.code})${s.status !== "ACTIVE" ? ` · ${s.status.toLowerCase()}` : ""}` })),
    Item: products.map((p) => ({ value: p.id, label: p.name })),
    Customer: customers.map((c) => ({ value: c, label: c })),
  }
}
