import { h1, h2, p, ul, ol, note, table, c, json, codeBlock } from "./lib.mjs"

export function part3() {
  let o = h1("API Conventions")
  o += h2("Base URL, style and versioning")
  o += table(["Item", "Convention"], [
    ["Base URL", "<code>https://&lt;site&gt;/api/method/galana_portal.api.&lt;module&gt;.&lt;function&gt;</code>"],
    ["Style", "RPC over HTTPS, JSON bodies (<code>Content-Type: application/json</code>), UTF-8."],
    ["Verbs", "<b>GET</b> = read (safe, cacheable), <b>POST</b> = create/update/action. <code>PUT/DELETE</code> are not used (Frappe whitelisted methods accept GET/POST; enforced with <code>@frappe.whitelist(methods=[…])</code>)."],
    ["Versioning", "Breaking changes ship as a new package <code>galana_portal.api.v2.*</code> alongside <code>v1</code>. The routes in this document are <b>v1</b> and omit the <code>v1</code> segment for brevity (<code>galana_portal.api.&lt;module&gt;</code> ≡ <code>galana_portal.api.v1.&lt;module&gt;</code> via a re-export in <code>api/__init__.py</code>)."],
    ["Naming", "Modules are plural nouns (<code>stations</code>, <code>topups</code>); functions are <code>list</code>, <code>get</code>, <code>save</code>, <code>create</code>, <code>set_status</code>, <code>decide</code>, or a verb for actions. Params/JSON keys are <code>snake_case</code>."],
    ["Content negotiation", "Exports return <code>text/csv; charset=utf-8</code> with <code>Content-Disposition: attachment</code>. Everything else is <code>application/json</code>."],
  ])
  o += h2("Response envelope")
  o += p("Frappe automatically wraps the return value of a whitelisted method in <code>{\"message\": …}</code>. Every Galana method returns the envelope below <b>as that value</b>. All examples in §7 show the envelope (the value of <code>message</code>).")
  o += json({ message: { success: true, data: "<object | array | null>", meta: { page: 1, page_size: 8, total_rows: 42, total_pages: 6 }, request_id: "req_8f2c1a7e" } })
  o += table(["Field", "Type", "Description"], [
    ["<code>success</code>", "boolean", "<code>true</code> on success, <code>false</code> on error."],
    ["<code>data</code>", "object | array | null", "Payload. List endpoints return an array."],
    ["<code>meta</code>", "object", "Present on list endpoints: <code>page</code>, <code>page_size</code>, <code>total_rows</code>, <code>total_pages</code>; optional <code>summary</code> (aggregates shown in KPI cards, e.g. outstanding liability) and <code>facets</code> (e.g. distinct regions for filters)."],
    ["<code>request_id</code>", "string", "Correlation id (also in <code>X-Request-Id</code>); logged in Error Log / Audit Log."],
  ], { cls: "schema" })
  o += h2("Error format and HTTP status codes")
  o += p("Errors set the HTTP status and return an error envelope. The decorator <code>@api_endpoint</code> (§8.2) converts Python exceptions into this shape; raw Frappe tracebacks are never returned (they go to Error Log).")
  o += json({ message: { success: false, error: { code: "VALIDATION_ERROR", message: "Quantity exceeds the ticket's remaining authorised balance.", details: [{ field: "quantity_l", message: "Must be ≤ 50.00" }] }, request_id: "req_8f2c1a7e" } })
  o += table(["error.code", "HTTP", "Meaning", "Frappe exception mapped"], [
    ["AUTH_REQUIRED", "401", "Missing/expired session or invalid token", "<code>frappe.AuthenticationError</code>, <code>SessionExpired</code>"],
    ["PERMISSION_DENIED", "403", "Role lacks permission, or record out of scope where 404 is not appropriate", "<code>frappe.PermissionError</code>"],
    ["SEGREGATION_VIOLATION", "403", "Maker attempted to approve/decide their own item", "custom <code>SegregationOfDutiesError</code>"],
    ["NOT_FOUND", "404", "Record does not exist <b>or is outside the caller’s scope</b>", "<code>frappe.DoesNotExistError</code>"],
    ["VALIDATION_ERROR", "422", "Schema/range/enum/business validation failed; <code>details[]</code> lists fields", "<code>frappe.ValidationError</code>"],
    ["CONFLICT", "409", "State conflict (already decided, duplicate reference, stale <code>expected_modified</code>)", "<code>frappe.DuplicateEntryError</code>, <code>TimestampMismatchError</code>"],
    ["ILLEGAL_TRANSITION", "409", "Transaction/state-machine move not allowed", "custom <code>IllegalTransitionError</code>"],
    ["BUSINESS_RULE_VIOLATION", "422", "Domain rule (limit exceeded, insufficient wallet, station not eligible…). <code>error.reason</code> carries a machine key such as <code>WALLET_INSUFFICIENT_FUNDS</code>", "custom <code>BusinessRuleError</code>"],
    ["RATE_LIMITED", "429", "Rate limit exceeded; <code>Retry-After</code> header set", "<code>frappe.TooManyRequestsError</code>"],
    ["INTEGRATION_ERROR", "502", "Jaguar/JPL call failed or timed out", "custom <code>IntegrationError</code>"],
    ["INTERNAL_ERROR", "500", "Unexpected error; logged to Error Log with <code>request_id</code>", "any other exception"],
  ])
  o += h2("Pagination, filtering, sorting and search")
  o += table(["Parameter", "Applies to", "Rules"], [
    ["<code>page</code>, <code>page_size</code>", "All list endpoints", "Offset pagination: <code>limit_start = (page-1)*page_size</code>, <code>limit_page_length = page_size</code>. Default page_size <b>8</b> (matches the UI), max <b>100</b>; larger values are clamped. <code>meta.total_rows</code> from a <code>COUNT(*)</code> with the same filters."],
    ["<code>search</code>", "Lists with a search box", "Case-insensitive <code>LIKE %term%</code> across the endpoint’s documented columns (each documented in the endpoint). Trimmed; empty = no filter; max 100 chars."],
    ["Named filters", "Per endpoint", "Explicit params (<code>status</code>, <code>station</code>, <code>customer</code>, <code>from_date</code>, <code>to_date</code>, <code>type</code>, …). <b>No free-form filter JSON</b> is accepted from clients (prevents filtering on unauthorised columns)."],
    ["<code>from_date</code>, <code>to_date</code>", "Date-range lists", "Inclusive dates in <code>YYYY-MM-DD</code>, interpreted in <b>Africa/Nairobi</b>; converted to UTC bounds server-side."],
    ["<code>sort_by</code>, <code>sort_order</code>", "All list endpoints", "<code>sort_by</code> must be in the endpoint’s whitelist (default <code>creation</code>) else 422. <code>sort_order</code> asc|desc, default desc. A stable tiebreaker <code>name</code> is always appended."],
    ["Status values", "Filters", "Exact enum strings as defined in §4.3 (UPPER_SNAKE)."],
  ])
  o += note("Because the dashboard drives filters from the URL query string (<code>?search=&amp;status=&amp;page=</code>), the BFF forwards those parameters unchanged; unknown parameters are ignored, invalid enum values return 422.", "info")
  o += h2("Idempotency and concurrency")
  o += ul(["<b><code>Idempotency-Key</code> header</b> (UUID, ≤ 64 chars) is <b>mandatory</b> for <code>pos.authorise</code> and recommended for <code>topups.create</code>, <code>creditnotes.create</code>, <code>adjustments.create</code>. Same key + same caller ⇒ the original result is returned (HTTP 200, <code>data.duplicate = true</code>) and nothing is created twice. Keys are stored 24 h (transaction: permanently on the DocType).", "<b>Open-transaction guard</b>: a second authorise for a ticket that already has a non-terminal transaction returns the existing transaction (<code>duplicate:true</code>) rather than creating another.", "<b>Optimistic locking</b> (optional): edit endpoints accept <code>expected_modified</code>; mismatch ⇒ 409 CONFLICT.", "<b>Pessimistic locking</b> for money: wallet rows are read with <code>SELECT … FOR UPDATE</code> (<code>frappe.db.get_value(..., for_update=True)</code>) inside the same transaction that writes the ledger entry."])
  o += h2("Dates, money and identifiers")
  o += table(["Kind", "Format"], [["Datetime", "ISO-8601 UTC with <code>Z</code>, e.g. <code>2026-09-24T01:16:09Z</code>. (Frappe stores site-timezone naive values; the API layer converts.)"], ["Date", "<code>YYYY-MM-DD</code>"], ["Money", "JSON number, 2 dp, KES (e.g. <code>9025.00</code>)"], ["Quantity", "JSON number, litres, 2 dp"], ["Identifier", "Frappe <code>name</code> string (case-sensitive)"], ["Booleans", "<code>true</code>/<code>false</code> (never 0/1)"]])
  o += h2("Standard request headers")
  o += table(["Header", "Used by", "Description"], [["<code>Cookie: sid=…</code>", "Portal", "Session cookie"], ["<code>X-Frappe-CSRF-Token</code>", "Portal POSTs", "From <code>auth.me</code>"], ["<code>Authorization: token key:secret</code>", "POS / webhooks", "Service credentials"], ["<code>X-Device-Id</code>", "POS", "Must match the device bound to the token"], ["<code>Idempotency-Key</code>", "POS + creates", "See §5.5"], ["<code>X-Request-Id</code>", "Optional", "Client-generated correlation id echoed back"], ["<code>X-Signature</code>, <code>X-Timestamp</code>", "Jaguar / JPL webhooks", "HMAC-SHA256 of raw body; ≤ 5 min skew"]])
  return o
}

export function matrixHtml(endpoints) {
  const code = (fn) => endpoints.find((e) => e.fn === fn)?.code ?? `??${fn}`
  const M = [
    ["/login", ["auth.login"]],
    ["Topbar: profile, settings, bell counts", ["auth.me", "notifications.counts", "notifications.list", "notifications.mark_read"]],
    ["/dashboard", ["dashboard.summary", "dashboard.consumption_trend", "dashboard.daily_quote"]],
    ["/validate-ticket", ["pos.validate_ticket", "pos.authorise"]],
    ["/dispensing/[transactionId]", ["pos.get_transaction", "pos.start_fuelling", "pos.complete", "pos.cancel"]],
    ["/fuel-tickets, /fuel-tickets/[id]", ["tickets.list", "tickets.get"]],
    ["/transactions, /transactions/[id]", ["transactions.list", "transactions.get", "reversals.request"]],
    ["/failed-transactions", ["exceptions.summary", "exceptions.list", "exceptions.get", "exceptions.resolve"]],
    ["/stations", ["stations.list", "stations.get", "stations.save", "stations.set_status", "stations.bulk_upload"]],
    ["/stations/dealers", ["dealers.list", "dealers.get", "dealers.save"]],
    ["/stations/pos-devices", ["pos_devices.list", "pos_devices.get", "pos_devices.register", "pos_devices.set_status", "pos_devices.versions", "pos_devices.add_version", "pos_devices.remove_version"]],
    ["/stations/epra-prices", ["products.epra_prices", "products.epra_price_save", "products.epra_prices_bulk_upload"]],
    ["/funding-wallet (overview, history)", ["wallet.summary", "topups.list", "topups.get", "wallet.statement"]],
    ["/funding-wallet/topup", ["topups.create"]],
    ["/funding-wallet/approvals", ["topups.list", "topups.decide"]],
    ["/settlements, /settlements/[id]", ["settlements.list", "settlements.get", "settlements.mark_settled", "settlements.dealer_statement"]],
    ["/credit-notes", ["creditnotes.list", "creditnotes.get", "creditnotes.create", "creditnotes.decide"]],
    ["/adjustments", ["adjustments.list", "adjustments.get", "adjustments.create", "adjustments.decide"]],
    ["/reversals", ["reversals.list", "reversals.get", "reversals.decide"]],
    ["/reconciliation", ["reconciliation.summary", "reconciliation.list", "reconciliation.run", "reconciliation.resolve"]],
    ["/reports (Finance / Ops / Jaguar / Dealer)", ["reports.finance", "reports.ops", "reports.jaguar", "reports.dealer"]],
    ["CSV export buttons", ["export.download"]],
    ["/customers, /customers/[id]", ["customers.list", "customers.get"]],
    ["/administration/users", ["users.list", "users.get", "users.save", "users.set_status", "users.reset_password", "users.roles"]],
    ["/administration/audit-log", ["audit.list", "audit.get", "audit.entity_types"]],
    ["/administration/integrations", ["integrations.registry"]],
    ["/administration/settings", ["settings.get", "settings.save"]],
    ["Invoices / payments views (proposed)", ["accounting.invoices", "accounting.invoice_get", "accounting.payments"]],
  ]
  return table(["Dashboard screen / component", "API endpoints used"], M.map(([s, fns]) => [s, fns.map((f) => `<a href="#ep-${code(f)}"><code>${code(f)}</code></a>`).join(" ")]))
}
