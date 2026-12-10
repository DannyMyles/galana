import { ALL_PERMS, rolesFor } from "./rbac.mjs"
export const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
export const toc = []
let counters = [0, 0, 0]
export function resetCounters() { counters = [0, 0, 0] }
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")

export function h1(title, opts = {}) {
  counters = [counters[0] + 1, 0, 0]
  const num = `${counters[0]}`
  const id = `s-${num}-${slug(title)}`
  toc.push({ level: 1, num, title, id })
  return `<h1 id="${id}" class="${opts.pageBreak === false ? "" : "pb"}"><span class="num">${num}</span> ${esc(title)}</h1>`
}
export function h2(title) {
  counters = [counters[0], counters[1] + 1, 0]
  const num = `${counters[0]}.${counters[1]}`
  const id = `s-${num.replace(/\./g, "-")}-${slug(title)}`
  toc.push({ level: 2, num, title, id })
  return `<h2 id="${id}"><span class="num">${num}</span> ${esc(title)}</h2>`
}
export function h3(title) { return `<h3>${esc(title)}</h3>` }
export const p = (t) => `<p>${t}</p>`
export const ul = (items) => `<ul>${items.map((i) => `<li>${i}</li>`).join("")}</ul>`
export const ol = (items) => `<ol>${items.map((i) => `<li>${i}</li>`).join("")}</ol>`
export const note = (t, kind = "info") => `<div class="note ${kind}">${t}</div>`
export const c = (t) => `<code>${esc(t)}</code>`

export function table(headers, rows, opts = {}) {
  const cls = opts.cls ? ` class="${opts.cls}"` : ""
  return `<table${cls}><thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((cell) => `<td>${cell ?? ""}</td>`).join("")}</tr>`)
    .join("")}</tbody></table>`
}
export function json(obj) {
  const s = typeof obj === "string" ? obj : JSON.stringify(obj, null, 2)
  return `<pre class="json">${esc(s)}</pre>`
}
export function codeBlock(src, lang = "") { return `<pre class="code ${lang}">${esc(src)}</pre>` }

/** rows: [name, type, R|O, description] */
export function schemaTable(rows) {
  return table(["Field", "Type", "Req.", "Description"], rows.map(([n, t, r, d]) => [`<code>${esc(n)}</code>`, `<span class="type">${esc(t)}</span>`, r === "R" ? "<b>Yes</b>" : r === "O" ? "No" : r || "", d]), { cls: "schema" })
}

// ---- endpoint registry ----
export const endpoints = []
export const STD_LIST_PARAMS = [
  ["page", "integer", "O", "1-based page number. Default 1."],
  ["page_size", "integer", "O", "Rows per page. Default 8 (UI), min 1, max 100."],
  ["search", "string", "O", "Free-text search across the fields listed in the endpoint's business logic."],
  ["sort_by", "string", "O", "Whitelisted column name. Default: creation."],
  ["sort_order", "string", "O", "asc | desc. Default desc."],
]
export const TAGS = []
export function tag(id, title, blurb) { TAGS.push({ id, title, blurb, eps: [] }); return id }

export function E(def) {
  const t = TAGS.find((x) => x.id === def.tag)
  if (def.perm) {
    const parts = def.perm.split("|").map((x) => x.trim())
    if (parts.every((x) => ALL_PERMS.has(x))) {
      const service = (def.roles ?? "").split(",").map((x) => x.trim()).filter((x) => x.includes("(service)"))
      def.roles = [...rolesFor(parts), ...service].join(", ")
    }
  }
  def.seq = t.eps.length + 1
  def.code = `${def.tag}-${String(def.seq).padStart(2, "0")}`
  def.route = `/api/method/galana_portal.api.${def.fn}`
  t.eps.push(def)
  endpoints.push(def)
  return def
}

export const envelope = (data, meta) => ({ success: true, data, ...(meta ? { meta } : {}), request_id: "req_8f2c1a7e" })
export const pageMeta = (total = 1, page = 1, size = 8) => ({ page, page_size: size, total_rows: total, total_pages: Math.max(1, Math.ceil(total / size)) })

export function renderEndpoint(e) {
  const anchor = `ep-${e.code}`
  const authTxt = e.auth ?? "Session cookie (sid) — portal user"
  const params = []
  if (e.list) params.push(...STD_LIST_PARAMS)
  if (e.query) params.push(...e.query)
  const headers = e.headers ?? []
  let out = `<section class="ep"><h3 id="${anchor}" class="epTitle"><span class="mth ${e.method}">${e.method}</span> <span class="epcode">${e.code}</span> ${esc(e.summary)}</h3>`
  out += `<div class="route"><code>${e.method} ${esc(e.route)}</code></div>`
  out += table(["Property", "Value"], [
    ["Whitelisted method", `<code>galana_portal.api.${esc(e.fn)}</code>`],
    ["Authentication", authTxt],
    ["Allowed roles", e.roles],
    ["Required permission", e.perm ? `<code>${esc(e.perm)}</code>` : "—"],
    ["Data scope", e.scope ?? "All records the role may read (see §3.3–3.5)."],
  ], { cls: "kv" })
  out += p(e.purpose)
  if (headers.length) out += `<h4>Request headers</h4>` + schemaTable(headers)
  if (params.length) out += `<h4>Query parameters</h4>` + schemaTable(params)
  if (e.body) out += `<h4>Request body <span class="ct">application/json</span></h4>` + schemaTable(e.body)
  if (e.reqEx) out += `<h4>Example request</h4>` + json(e.reqEx)
  else if (e.method === "GET") {
    const q = e.exQuery ? `?${e.exQuery}` : ""
    out += `<h4>Example request</h4>` + codeBlock(`GET ${e.route}${q}\nCookie: sid=<session-id>\nAccept: application/json`)
  }
  if (e.resFields) out += `<h4>Response fields <span class="ct">data</span></h4>` + schemaTable(e.resFields)
  const data = e.example
  const body = e.list ? envelope(Array.isArray(data) ? data : [data], e.meta ?? pageMeta(Array.isArray(data) ? data.length : 1)) : envelope(data ?? null)
  out += `<h4>Success response <span class="ct">200 OK</span></h4>` + json(e.rawResponse ?? body)
  const errs = [...(e.errors ?? []), ["AUTH_REQUIRED", "401", "No valid session / token."], ["PERMISSION_DENIED", "403", "Authenticated but role lacks the required permission or record scope."]]
  out += `<h4>Errors</h4>` + table(["Code", "HTTP", "Returned when"], errs.map(([a, b, d]) => [`<code>${a}</code>`, b, d]))
  if (e.errEx) out += `<h4>Example error <span class="ct">${e.errEx.status}</span></h4>` + json(e.errEx.body)
  if (e.logic?.length) out += `<h4>Business logic &amp; validations</h4>` + ul(e.logic)
  if (e.split) out += `<h4>Frappe / ERPNext vs custom logic</h4>` + table(["Handled by Frappe / ERPNext", "Custom application logic (galana_portal)"], [[ul(e.split[0]), ul(e.split[1])]], { cls: "split" })
  out += `</section>`
  return out
}

// ---- OpenAPI export ----
const tsType = (t) => {
  const s = t.toLowerCase()
  if (s.startsWith("integer") || s === "int") return { type: "integer" }
  if (s.startsWith("number") || s.startsWith("decimal") || s === "float" || s === "currency") return { type: "number" }
  if (s.startsWith("boolean") || s === "bool") return { type: "boolean" }
  if (s.startsWith("array")) return { type: "array", items: {} }
  if (s.startsWith("object")) return { type: "object" }
  if (s.startsWith("datetime")) return { type: "string", format: "date-time" }
  if (s.startsWith("date")) return { type: "string", format: "date" }
  return { type: "string" }
}
function rowsToSchema(rows) {
  const properties = {}, required = []
  for (const [n, t, r, d] of rows) { properties[n] = { ...tsType(t), description: d }; if (r === "R") required.push(n) }
  return { type: "object", properties, ...(required.length ? { required } : {}) }
}
export function openapi() {
  const paths = {}
  for (const e of endpoints) {
    const params = [...(e.list ? STD_LIST_PARAMS : []), ...(e.query ?? [])].map(([n, t, r, d]) => ({ name: n, in: "query", required: r === "R", description: d, schema: tsType(t) }))
    const op = {
      tags: [e.tag], operationId: e.fn.replace(/\./g, "_"), summary: e.summary, description: e.purpose.replace(/<[^>]+>/g, ""),
      security: e.auth?.startsWith("Public") ? [] : [{ sessionCookie: [] }],
      "x-required-permission": e.perm ?? null, "x-allowed-roles": e.roles.replace(/<[^>]+>/g, ""),
      ...(params.length ? { parameters: params } : {}),
      ...(e.body ? { requestBody: { required: true, content: { "application/json": { schema: rowsToSchema(e.body), ...(e.reqEx ? { example: e.reqEx } : {}) } } } } : {}),
      responses: {
        "200": { description: "Success", content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean" }, data: e.resFields ? rowsToSchema(e.resFields) : {}, meta: { type: "object" }, request_id: { type: "string" } } }, example: e.rawResponse ?? (e.list ? envelope([].concat(e.example ?? []), e.meta ?? pageMeta()) : envelope(e.example ?? null)) } } },
        "401": { $ref: "#/components/responses/Error" }, "403": { $ref: "#/components/responses/Error" },
        ...Object.fromEntries((e.errors ?? []).map(([, h]) => [h, { $ref: "#/components/responses/Error" }])),
      },
    }
    paths[`/api/method/galana_portal.api.${e.fn}`] = { ...(paths[`/api/method/galana_portal.api.${e.fn}`] ?? {}), [e.method.toLowerCase()]: op }
  }
  return {
    openapi: "3.0.3",
    info: { title: "Galana Portal API (Frappe)", version: "1.0.0", description: "Whitelisted-method API exposed by the galana_portal Frappe app. Responses are wrapped by Frappe as {\"message\": <envelope>}; schemas below describe the envelope." },
    servers: [{ url: "https://portal-erp.galana.co.ke", description: "Production (example)" }, { url: "http://localhost:8000", description: "Local bench" }],
    tags: TAGS.map((t) => ({ name: t.id, description: t.title })),
    paths,
    components: {
      securitySchemes: { sessionCookie: { type: "apiKey", in: "cookie", name: "sid" }, deviceToken: { type: "apiKey", in: "header", name: "Authorization", description: "token <api_key>:<api_secret> (POS devices and integration service users)" } },
      responses: { Error: { description: "Error envelope", content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean", example: false }, error: { type: "object", properties: { code: { type: "string" }, message: { type: "string" }, details: { type: "array", items: { type: "object", properties: { field: { type: "string" }, message: { type: "string" } } } } } }, request_id: { type: "string" } } } } } } },
    },
  }
}
