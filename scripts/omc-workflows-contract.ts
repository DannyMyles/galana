/**
 * Contract test: the portal's Frappe client against a running jpl_fuel_card site.
 * Walks a COCO Station Creation end to end (OMC steps via the portal client, JPL steps via
 * Frappe's own apply_workflow, as Desk does) and checks the EPRA approval and the closed bypasses.
 * Workflows are found by doctype in the catalog Frappe serves; nothing about a flow is assumed.
 *
 * Writes test records to the target site: run it against a test site only.
 *
 *   FUEL_CARD_API_URL=http://127.0.0.1:8010 \
 *   FUEL_CARD_PARTNER_USERNAME=... FUEL_CARD_PARTNER_PASSWORD=... \
 *   OMC_TEST_INITIATOR=<Galana OPS user> OMC_TEST_APPROVER=<Galana OMC approver> \
 *   OMC_TEST_JPL_USERS=<comma-separated JPL desk users> OMC_TEST_PASSWORD=<their password> \
 *   OMC_TEST_PRODUCT=<fuel Item code> \
 *   npx tsx scripts/omc-workflows-contract.ts
 */
import * as fc from "../src/lib/integrations/fuel-card-partner"

const env = (name: string) => {
  const value = process.env[name]
  if (!value) throw new Error(`Set ${name} (see the header of this script).`)
  return value
}
const BASE = env("FUEL_CARD_API_URL").replace(/\/$/, "")
const OPS = env("OMC_TEST_INITIATOR")
const APPROVER = env("OMC_TEST_APPROVER")
const JPL_USERS = env("OMC_TEST_JPL_USERS").split(",").map((u) => u.trim()).filter(Boolean)
const PASSWORD = env("OMC_TEST_PASSWORD")
const PRODUCT = env("OMC_TEST_PRODUCT")

const results: string[] = []
const check = (label: string, ok: boolean, detail = "") => results.push(`${ok ? "PASS" : "FAIL"} ${label}${detail ? `: ${detail}` : ""}`)
async function refused(label: string, fn: () => Promise<unknown>) {
  try {
    await fn()
    check(label, false, "was allowed")
  } catch (e) {
    check(label, true, (e as Error).message)
  }
}

type Session = { cookie: string; roles: string[] }
const sessions = new Map<string, Session>()

async function desk(user: string): Promise<Session> {
  if (!sessions.has(user)) {
    const login = await fetch(`${BASE}/api/method/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ usr: user, pwd: PASSWORD }) })
    if (!login.ok) throw new Error(`Desk login failed for ${user}`)
    const cookie = (login.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ")
    const roles = await fetch(`${BASE}/api/method/frappe.core.doctype.user.user.get_roles`, { headers: { cookie } }).then((r) => r.json()).then((b) => b.message ?? [])
    sessions.set(user, { cookie, roles })
  }
  return sessions.get(user)!
}

/** Applies the action as whichever JPL user Frappe currently offers it to (what the Desk button would do). */
async function jplStep(doctype: string, name: string, action: string) {
  for (const user of JPL_USERS) {
    const { cookie } = await desk(user)
    const doc = await (await fetch(`${BASE}/api/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}`, { headers: { cookie } })).json()
    if (!doc.data) continue
    const offered = await fetch(`${BASE}/api/method/frappe.model.workflow.get_transitions`, {
      method: "POST", headers: { "Content-Type": "application/json", cookie }, body: JSON.stringify({ doc: doc.data }),
    }).then((r) => r.json()).then((b) => (b.message ?? []) as { action: string }[])
    if (!offered.some((t) => t.action === action)) continue
    const res = await fetch(`${BASE}/api/method/frappe.model.workflow.apply_workflow`, {
      method: "POST", headers: { "Content-Type": "application/json", cookie }, body: JSON.stringify({ doc: doc.data, action }),
    })
    const body = await res.json()
    if (!res.ok) throw new Error(`${action} by ${user}: ${JSON.stringify(body).slice(0, 300)}`)
    return { user, state: body.message[doc.data.workflow_state !== undefined ? "workflow_state" : "status"] as string }
  }
  throw new Error(`None of OMC_TEST_JPL_USERS is offered '${action}' on ${doctype} ${name}`)
}

async function main() {
  const catalog = await fc.getWorkflowCatalog(OPS)
  check("catalog comes from Frappe", catalog.length > 0, catalog.map((w) => w.code).join(", "))
  const stations = catalog.find((w) => w.doctype === "Galana Station Request")
  const epra = catalog.find((w) => w.doctype === "Galana EPRA Price Update")
  if (!stations || !epra) throw new Error("Station Creation / EPRA workflows are not in the catalog for the initiator")
  check("initiator can start Station Creation", stations.canCreate)
  const dealer = stations.createFields.find((f) => f.fieldname === "dealer")
  check("field conditions come from the doctype", Boolean(dealer?.dependsOn), String(dealer?.dependsOn))
  check("child-table columns come from the doctype", (stations.createFields.find((f) => f.fieldtype === "Table")?.fields?.length ?? 0) > 0)

  const code = `CT-${Date.now().toString(36).toUpperCase()}`
  const created = await fc.createWorkflowRequest(OPS, stations.code, {
    station_name: `Contract Test ${code}`, station_code: code, ownership_type: "COCO",
    planned_launch_date: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10), station_type: "Retail",
    number_of_pumps: 1, operating_hours: "24 hours", physical_address: "Test Rd", region: "Nairobi",
    latitude: -1.3, longitude: 36.8, contact_number: `07${Date.now().toString().slice(-8)}`,
    pumps: [{ pump_number: 1, nozzle_number: 1, product: PRODUCT }],
  })
  check("created and submitted to the OMC approver", created.waitingOn === "OMC", `${created.state} / ${created.lane}`)
  check("approver sees it as a task", (await fc.listWorkflowRequests(APPROVER, { scope: "tasks" })).some((t) => t.id === created.id && t.canAct))
  check("initiator is offered nothing", (await fc.getWorkflowRequest(OPS, stations.code, created.id)).actions.length === 0)
  const approve = (await fc.getWorkflowRequest(APPROVER, stations.code, created.id)).actions.find((a) => !a.commentRequired)
  const reject = (await fc.getWorkflowRequest(APPROVER, stations.code, created.id)).actions.find((a) => a.commentRequired)
  if (!approve || !reject) throw new Error("Approver should be offered an approve and a reject action")
  await refused("initiator cannot approve their own request", () => fc.applyWorkflowAction(OPS, stations.code, created.id, approve.action))
  await refused("rejecting needs a reason", () => fc.applyWorkflowAction(APPROVER, stations.code, created.id, reject.action))
  const moved = await fc.applyWorkflowAction(APPROVER, stations.code, created.id, approve.action, { comment: "Checked GPS" })
  check("OMC approval hands over to JPL", moved.waitingOn === "JPL", moved.state)

  // JPL steps until the request is finished, each by whoever Frappe offers it to.
  let current = moved
  for (let i = 0; i < 10 && !current.terminal; i++) {
    const next = stations.transitions.find((t) => t.state === current.state && !t.byOMC && !t.system && !/reject|return|cancel/i.test(t.action))
    if (!next) break
    const step = await jplStep(stations.doctype, created.id, next.action)
    check(`JPL ${next.action} in Desk`, true, `${step.user} -> ${step.state}`)
    current = await fc.getWorkflowRequest(OPS, stations.code, created.id)
  }
  check("request finished", current.terminal, current.state)
  check("timeline has the approver's comment", current.timeline.some((t) => t.text.includes("Checked GPS")))
  const station = await fc.getStation(String(current.data.station))
  check("station created as onboarding", station.status === "ONBOARDING", station.status)

  const price = await fc.addEpraPrice(OPS, PRODUCT, 201.5, new Date(Date.now() + 864e5).toISOString().slice(0, 10))
  check("a direct EPRA price becomes an approval request", price.code === epra.code && price.waitingOn === "OMC", price.state)
  const epraApprove = (await fc.getWorkflowRequest(APPROVER, epra.code, price.id)).actions.find((a) => !a.commentRequired)!
  const done = await fc.applyWorkflowAction(APPROVER, epra.code, price.id, epraApprove.action)
  check("EPRA approved", done.terminal, done.state)
  check("price applied, linked to its request", (await fc.listEpraPriceHistory()).some((h) => h.priceUpdate === price.id))

  const csv = new Blob([`region,product,price\n,${PRODUCT},199\n`], { type: "text/csv" })
  const uploaded = await fc.uploadPrivateFile(csv, `epra-${code}.csv`)
  check("portal uploads files to the ERP as private", uploaded.fileUrl.startsWith("/private/files/"), uploaded.fileUrl)
  const withFile = await fc.createWorkflowRequest(OPS, epra.code, {
    cycle: `Upload ${code}`, effective_from: new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10),
    epra_document: uploaded.fileUrl, prices: [{ region: "", product: PRODUCT, price_per_litre: 199 }],
  })
  check("request saves with the uploaded file", withFile.data.epra_document === uploaded.fileUrl)

  await refused("direct station create is refused", () =>
    fc.saveStation(OPS, null, { code: `X-${code}`, name: "x", region: "x", county: "x", productIds: [PRODUCT], dealer: "x" } as never))
  check("notifications reach the approver", (await fc.listWorkflowNotifications(APPROVER)).rows.length > 0)
}

main()
  .catch((e) => results.push(`CRASH ${(e as Error).stack}`))
  .finally(() => {
    console.log(results.join("\n"))
    process.exitCode = results.some((r) => !r.startsWith("PASS")) ? 1 : 0
  })
