import fs from "node:fs"
import path from "node:path"
import { execSync } from "node:child_process"
import { chromium } from "playwright"
import * as L from "./lib.mjs"
import { part1 } from "./narrative1.mjs"
import { part2 } from "./doctypes.mjs"
import { part3, matrixHtml } from "./narrative2.mjs"
import { part8, appendices } from "./guidance.mjs"
import "./endpoints1.mjs"; import "./endpoints2.mjs"; import "./endpoints3.mjs"; import "./endpoints4.mjs"

const OUT = path.resolve(import.meta.dirname, "..")
const { h1, h2, table, esc, toc, endpoints, TAGS, renderEndpoint } = L
const DATE = "24 September 2026"
const VERSION = "1.0"

// ---------- body ----------
let body = ""
body += `<div class="bodymark">§§BODY§§</div>`
body += part1()
body += part2()
body += part3()
body += h1("Dashboard Screen → API Map") + L.p("Which endpoints each dashboard screen calls. Use it to verify coverage: every screen and every button in the UI maps to at least one endpoint below.") + matrixHtml(endpoints)

// API reference, grouped so section numbers match cross-references (§7.n)
const GROUPS = [["AUTH"], ["DASH", "NTF"], ["CUST"], ["PROD"], ["STN"], ["DLR"], ["POSD"], ["TKT"], ["POS"], ["TXN", "EXC"], ["WAL"], ["REV"], ["SET"], ["CN"], ["ADJ"], ["REC"], ["ACC"], ["RPT", "EXP"], ["USR"], ["AUD"], ["CFG"], ["INT", "JAG"]]
body += h1("API Reference")
body += L.p("Every endpoint below is a Frappe whitelisted method called as <code>/api/method/galana_portal.api.&lt;module&gt;.&lt;function&gt;</code>. Each entry gives: purpose, authentication, roles, permission, parameters, request body, response schema, examples, errors, business logic, and the Frappe-vs-custom split. The same content is available as <code>Galana-Portal-OpenAPI.json</code>. Reminder: the JSON shown is the value of Frappe’s <code>message</code> wrapper (§5.2).")
body += L.note("<b>Common to every endpoint</b>: <code>AUTH_REQUIRED (401)</code> and <code>PERMISSION_DENIED (403)</code> are always possible and are listed on each endpoint. List endpoints accept <code>page, page_size, search, sort_by, sort_order</code> (§5.4) in addition to their named filters.", "info")
for (const g of GROUPS) {
  const tags = g.map((id) => TAGS.find((t) => t.id === id))
  body += h2(tags.map((t) => t.title).join(" & "))
  for (const t of tags) {
    body += `<p class="tagblurb"><b>${esc(t.id)}</b> — ${t.blurb}</p>`
    for (const e of t.eps) body += renderEndpoint(e)
  }
}
const oa = L.openapi()
const sample = JSON.stringify({ "/api/method/galana_portal.api.topups.decide": { post: oa.paths["/api/method/galana_portal.api.topups.decide"].post } }, null, 2).slice(0, 2600) + "\n  …"
body += appendices(endpoints, sample)

// ---------- front matter ----------
const idOfTocEntry = (e) => e.id
function tocHtml(pages) {
  const rows = toc.map((e) => `<tr class="l${e.level}"><td class="tn">${e.num}</td><td><a href="#${e.id}">${esc(e.title)}</a></td><td class="tp">${pages?.[e.id] ?? ""}</td></tr>`).join("")
  return `<h1 class="front pb" id="toc">Table of Contents</h1><table class="toc">${rows}</table>`
}
function indexHtml(pages) {
  const rows = endpoints.map((e) => `<tr><td><a href="#ep-${e.code}"><b>${e.code}</b></a></td><td><span class="mth ${e.method}">${e.method}</span></td><td><code>${esc(e.fn)}</code></td><td>${esc(e.summary)}</td><td>${e.perm ? `<code>${esc(e.perm)}</code>` : "—"}</td><td class="tp">${pages?.[`ep-${e.code}`] ?? ""}</td></tr>`).join("")
  return `<h1 class="front pb" id="api-index">API Index</h1><p>${endpoints.length} endpoints. Click an ID to jump to its specification.</p><table class="idx"><thead><tr><th>ID</th><th>Verb</th><th>Method (<code>galana_portal.api.…</code>)</th><th>Summary</th><th>Permission</th><th>Page</th></tr></thead><tbody>${rows}</tbody></table>`
}
const cover = `
<div class="cover">
  <div class="brand">GALANA ENERGIES</div>
  <div class="bar"></div>
  <h1 class="ctitle">Galana Portal</h1>
  <h2 class="csub">Backend &amp; API Specification<br/>ERPNext / Frappe Implementation Reference</h2>
  <p class="cdesc">DocTypes · Workflows · Whitelisted API methods · Business logic · Security · Implementation guidance</p>
  <table class="kv cover-kv"><tbody>
    <tr><th>Document</th><td>Backend API &amp; DocType Specification</td></tr>
    <tr><th>Version</th><td>${VERSION} (baseline for backend build)</td></tr>
    <tr><th>Date</th><td>${DATE}</td></tr>
    <tr><th>Status</th><td>Issued for implementation</td></tr>
    <tr><th>Audience</th><td>Backend (Frappe/ERPNext) developers; frontend integrators; QA and security reviewers</td></tr>
    <tr><th>Source of truth</th><td>Galana Portal dashboard (Next.js 16) — 22 routes, 7 user roles, ${endpoints.length} API endpoints specified</td></tr>
    <tr><th>Companion file</th><td>Galana-Portal-OpenAPI.json (OpenAPI 3.0.3)</td></tr>
  </tbody></table>
  <div class="cfoot">Confidential — for Galana Energies and its implementation partners</div>
</div>
<h1 class="front pb" id="docctl">Document Control &amp; Summary</h1>
${table(["Version", "Date", "Author", "Change"], [[VERSION, DATE, "Solution architecture", "Initial issue: architecture, DocTypes, " + endpoints.length + " endpoints, security, implementation guidance."]])}
<h3>What is specified</h3>
${table(["Area", "Count / detail"], [
  ["Custom DocTypes (incl. 2 child tables)", "22 (module <code>Galana Portal</code>)"],
  ["Standard ERPNext/Frappe DocTypes used", "≈ 30 (Company, Customer, Supplier, Item, Item Price, Payment Entry, Sales/Purchase Invoice, Journal Entry, User, Role, User Permission, Workflow, Notification …)"],
  ["Custom fields on standard DocTypes", "17"],
  ["Workflows", "4 (top-up, credit note, adjustment, reversal — maker–checker)"],
  ["API endpoints", `${endpoints.length} across ${TAGS.length} functional areas`],
  ["Portal roles", "7 (+ 3 service roles) with the exact permission strings used by the dashboard"],
  ["State machine", "Fuel transaction — 12 states, 33 legal transitions"],
  ["Diagrams", "Architecture, ticket-redemption sequence, transaction state machine, entity overview"],
])}
<h3>How to use this document</h3>
${L.ul(["Start with §2 (architecture) and §3 (security) to understand boundaries and isolation rules.", "Create the DocTypes and custom fields in §4 (they map 1:1 to the dashboard’s data model).", "Implement endpoints in the order of §7 (auth → master data → POS → wallet/finance → reports). The <b>API Index</b> lists every endpoint with its permission; §6 maps screens to endpoints.", "Follow §8 for code patterns, caching, jobs, naming and the app folder structure.", "Read Appendix ‘Assumptions and open questions’ — a few partner-dependent items need confirmation before integration work."])}
`
const css = fs.readFileSync(new URL("./style.css", import.meta.url), "utf8")
const page = (pages) => `<!doctype html><html><head><meta charset="utf-8"><title>Galana Portal — Backend API Specification</title><style>${css}</style></head><body>${cover}${tocHtml(pages)}${indexHtml(pages)}${body}</body></html>`

// ---------- render (2 passes for TOC page numbers) ----------
const browser = await chromium.launch()
async function render(html, file) {
  const pg = await browser.newPage()
  await pg.setContent(html, { waitUntil: "load" })
  await pg.pdf({ path: file, format: "A4", printBackground: true, displayHeaderFooter: true, outline: true, tagged: true,
    margin: { top: "18mm", bottom: "16mm", left: "14mm", right: "14mm" },
    headerTemplate: `<div style="font-size:7px;width:100%;padding:0 14mm;color:#888;font-family:Helvetica,Arial,sans-serif;display:flex;justify-content:space-between"><span>Galana Portal — Backend &amp; API Specification</span><span>v${VERSION} · ${DATE}</span></div>`,
    footerTemplate: `<div style="font-size:7px;width:100%;padding:0 14mm;color:#888;font-family:Helvetica,Arial,sans-serif;display:flex;justify-content:space-between"><span>Confidential</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>` })
  await pg.close()
}
const tmp = path.join(OUT, "_pass1.pdf")
await render(page(null), tmp)
const nPages = Number(/Pages:\s+(\d+)/.exec(execSync(`pdfinfo "${tmp}"`).toString())[1])
const texts = []
for (let i = 1; i <= nPages; i++) texts.push(execSync(`pdftotext -f ${i} -l ${i} -layout "${tmp}" -`).toString())
const bodyStart = texts.findIndex((t) => t.includes("§§BODY§§"))
const pages = {}
const norm = (s) => s.replace(/\s+/g, " ")
for (const e of toc) {
  const needle = norm(`${e.num} ${e.title}`)
  const idx = texts.findIndex((t, i) => i >= bodyStart && norm(t).includes(needle))
  pages[e.id] = idx >= 0 ? idx + 1 : ""
}
for (const e of endpoints) {
  const idx = texts.findIndex((t, i) => i >= bodyStart && new RegExp(`(GET|POST)\\s+${e.code}\\s`).test(t))
  pages[`ep-${e.code}`] = idx >= 0 ? idx + 1 : ""
}
const final = path.join(OUT, "Galana-Portal-Backend-API-Specification.pdf")
await render(page(pages), final)
fs.rmSync(tmp)
fs.writeFileSync(path.join(OUT, "Galana-Portal-OpenAPI.json"), JSON.stringify(oa, null, 2))
await browser.close()
console.log("pages", nPages, "endpoints", endpoints.length, "missing:", [...Object.entries(pages)].filter(([, v]) => !v).map(([k]) => k))
