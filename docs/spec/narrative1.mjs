import { h1, h2, h3, p, ul, ol, note, table, c, json, codeBlock } from "./lib.mjs"
import { architecture, sequence, stateMachine } from "./diagrams.mjs"

import { ROLE_PERMISSIONS, ROLES, ROLE_LABEL } from "./rbac.mjs"
export { ROLE_LABEL }
const allPerms = [...new Set(ROLES.flatMap((r) => ROLE_PERMISSIONS[r]))].sort()

export function part1() {
  let o = ""
  o += h1("Introduction")
  o += h2("Purpose of this document")
  o += p("This document is the backend implementation reference for the <b>Galana Portal</b> — the web dashboard used by Galana Energies, its dealers and Jaguar (fleet customers) to run a prepaid fuel-ticket programme. It specifies the <b>Frappe DocTypes</b>, <b>custom fields</b>, <b>workflows</b>, <b>whitelisted API methods</b>, <b>business rules</b> and <b>security model</b> that must exist in the ERPNext/Frappe backend so that the existing Next.js dashboard can be switched from its current development data layer to the production Frappe backend without UI changes.")
  o += p("A backend developer should be able to read §4 to know exactly which DocTypes and fields to create, §5–§7 to know which endpoints to expose and what each accepts and returns, and §8 for the Frappe patterns to follow while building them.")
  o += h2("Audience and how to read it")
  o += ul(["<b>Backend developers (Frappe/Python)</b> — primary audience: §2 (architecture), §4 (DocTypes), §6 (screen→API matrix), §7 (API reference), §8 (implementation guidance).", "<b>Frontend developers</b> — §5 (API conventions), §6 and §7 for request/response contracts; a machine-readable OpenAPI 3.0 file (<code>openapi.json</code>) ships alongside this PDF.", "<b>QA / security reviewers</b> — §3 (security model) and the ‘Business logic’ block of every endpoint."])
  o += h2("Scope and mapping to the dashboard")
  o += p("The specification is derived from the dashboard as it is built today (22 routes, six roles, 60+ server actions). The request that commissioned this document lists generic modules (petroleum/LPG transactions, orders, invoices, payments, deliveries, statements, reports, notifications, profile). The table shows how each maps onto what the dashboard actually contains, so nothing is silently dropped.")
  o += table(["Requested module", "Represented in the dashboard as", "Coverage in this spec"], [
    ["Dashboard summary / overview", "Dashboard: wallet balance, total top-ups, MTD consumption, completed transactions, pending reconciliation, consumption trend, status donut, recent transactions, top stations, quote card", "Full — §7.2 (DASH-*)"],
    ["Customer information", "Customers list + customer detail (wallet, vehicles, tickets)", "Full — §7.3 (CUST-*)"],
    ["Products and product eligibility", "Fuel products (PMS, AGO, Lubricants), station-product availability, EPRA pump prices, ticket validation ‘station not authorised for product’", "Full — §7.4 (PROD-*), eligibility endpoint PROD-02"],
    ["Petroleum transactions", "Fuel transactions (PMS/AGO) — POS validate/authorise/dispense, transaction list, trace, failed-transaction queue", "Full — §7.8–7.10 (TKT, POS, TXN, EXC)"],
    ["LPG transactions", "<b>Not present</b> in the current UI. The product model (<code>Item</code> with <code>galana_product_category</code>) and the transaction DocType are category-agnostic, so LPG is an additive change (new Item + price list + station eligibility) with no new endpoints.", "Design provision only — see §4.1 note"],
    ["Orders", "The nearest equivalent is the <b>Top-up request</b> (Jaguar prepayment order) and the <b>Fuel ticket</b> (entitlement)", "Full — §7.11 (WAL-*), §7.8 (TKT-*)"],
    ["Invoices", "Dealer settlements (payable to dealer), Jaguar credit notes; accounting projections as ERPNext Sales/Purchase Invoices", "Full — §7.13, §7.14, plus read-only ERPNext invoice endpoints (ACC-*)"],
    ["Payments", "Prepaid receipts (approved top-ups) and settlement payments to dealers", "Full — WAL-*, SET-*, plus ACC-03 (Payment Entries)"],
    ["Deliveries", "Not a separate object: fuel is dispensed at the POS and recorded as a completed transaction (dispensed quantity, pump time)", "Covered by TXN-* / POS-*"],
    ["Statements", "Not in the UI yet; required by finance and dealers. Proposed wallet statement and dealer statement endpoints", "Proposed — WAL-06, SET-05 (marked ‘Proposed’)"],
    ["Reports", "Reports page: Finance, Operations, Jaguar, Dealer tabs; CSV exports", "Full — §7.18 (RPT-*), EXP-01"],
    ["Notifications", "Topbar notification counts (pending approvals, exceptions, etc.) and settings/bell menu", "Full — §7.2 (NTF-*)"],
    ["User / profile information", "Login, topbar profile (name, role), Users admin, Settings", "Full — §7.1 (AUTH-*), §7.19 (USR-*), §7.21 (CFG-*)"],
  ])
  o += note("<b>Where the dashboard and the requested module list differ, the dashboard wins.</b> Endpoints marked <b>Proposed</b> are not called by the UI today; they are included because the requested scope names them and finance/dealer users will need them. They are safe to defer.", "info")
  o += h2("Conventions used in this document")
  o += table(["Convention", "Meaning"], [
    ["<code>R</code> / <code>O</code> / <b>Yes</b> / No", "Required / optional in a schema table."],
    ["Types", "<code>string</code>, <code>integer</code>, <code>number</code> (decimal), <code>boolean</code>, <code>datetime</code> (ISO-8601 UTC), <code>date</code> (YYYY-MM-DD), <code>object</code>, <code>array&lt;T&gt;</code>."],
    ["Money", "Numbers in KES with 2 decimals (<code>Currency</code> fieldtype, precision 2). Never floats in Python: use <code>frappe.utils.flt(x, 2)</code> / <code>Decimal</code>."],
    ["Quantity", "Litres, 2 decimals (<code>Float</code> precision 2)."],
    ["JSON keys", "<code>snake_case</code> (Frappe convention). The Next.js BFF maps to camelCase for existing components."],
    ["Doc names", "The Frappe <code>name</code> (primary key) is returned as <code>name</code> and is the identifier used in <code>?name=</code> and in Link fields."],
    ["Frappe vs custom", "Each endpoint separates what standard Frappe/ERPNext already provides from custom code to be written in the <code>galana_portal</code> app."],
  ])

  // ---------------- ARCHITECTURE ----------------
  o += h1("Overall Architecture")
  o += h2("System overview")
  o += p("The solution has three tiers: the <b>Galana Portal</b> (Next.js 16, App Router) acting as a backend-for-frontend (BFF); a <b>Frappe bench</b> hosting ERPNext and a custom app <code>galana_portal</code>; and <b>external services</b> (Jaguar, JPL OMC, POS terminals, SMTP/SMS, API Ninjas). The browser never talks to Frappe directly.")
  o += architecture()
  o += h2("ERPNext / Frappe architecture")
  o += table(["Layer", "Component", "Role in this solution"], [
    ["Framework", "Frappe (v15 LTS or later)", "DocType engine, REST/RPC (<code>/api/method</code>, <code>/api/resource</code>), authentication, Role &amp; User Permissions, Workflow engine, Version/Activity logs, Notification Log, scheduler, background jobs, i18n."],
    ["ERP", "ERPNext (v15 LTS or later)", "Accounting (Chart of Accounts, GL Entry, Payment Entry, Sales/Purchase Invoice, Journal Entry), Selling (Customer), Buying (Supplier), Stock master (Item, Item Price, Price List), Company/Country."],
    ["Custom app", "<code>galana_portal</code>", "All Galana-specific DocTypes (Station, POS Device, Fuel Ticket, Fuel Transaction, Wallet, Settlement, Credit Note, Reversal, Reconciliation, Audit Log…), API layer, permission hooks, scheduled jobs and integration clients."],
    ["Data", "MariaDB 10.6+", "Single source of truth. Every financial mutation runs in one DB transaction."],
    ["Cache / queue", "Redis (cache, queue, socketio)", "Permission/settings cache, rate-limit counters, daily quote cache, job queues (<code>short</code>, <code>default</code>, <code>long</code>)."],
    ["Process model", "gunicorn + workers + scheduler + socketio", "Standard bench production setup (supervisor + nginx). Integration retries and reconciliation run in workers."],
  ])
  o += h2("Portal / dashboard architecture")
  o += ul(["<b>Next.js server components</b> render pages by calling the API client server-side, forwarding the user’s Frappe session. No Frappe credentials are ever shipped to the browser.", "<b>Server actions / route handlers</b> (today: <code>src/app/(portal)/**/actions.ts</code>, <code>/api/export/[dataset]</code>) become thin wrappers that call one whitelisted Frappe method each. Business rules live in Frappe only.", "<b>Client components</b> (tables, dialogs, filters) receive plain JSON; URL query strings drive filters and pagination (<code>?page=&amp;search=&amp;status=</code>) and are passed straight through as API query parameters.", "<b>Role-aware UI</b>: the portal reads <code>auth.me</code> once per session (roles, permissions, station/customer scope) and hides navigation; Frappe still enforces every rule — hiding UI is never an access control.", "<b>Loading / empty / error</b> states in the UI map 1:1 to the API envelope (<code>success:false</code> + <code>error.code</code>)."])
  o += h2("Frontend-to-Frappe communication")
  o += table(["Aspect", "Decision"], [
    ["Transport", "HTTPS only. Portal server → Frappe over the internal network or public HTTPS with allow-listed IP."],
    ["Style", "RPC-style whitelisted methods: <code>/api/method/galana_portal.api.&lt;module&gt;.&lt;function&gt;</code>. Chosen over <code>/api/resource</code> because responses are shaped for the UI, joined and permission-filtered in one round-trip."],
    ["Verbs", "GET for reads (idempotent, cacheable), POST for every mutation."],
    ["Session", "Portal users authenticate with <code>auth.login</code>; Frappe issues the <code>sid</code> cookie. The BFF stores it in an <b>HttpOnly, Secure, SameSite=Lax</b> cookie on the portal domain and replays it on each server-side call."],
    ["CSRF", "Mutations sent by the BFF include <code>X-Frappe-CSRF-Token</code> obtained from <code>auth.me</code> (Frappe enforces CSRF for session-cookie POSTs)."],
    ["Service accounts", "POS terminals and Jaguar/JPL webhooks use <code>Authorization: token api_key:api_secret</code> tied to a dedicated, least-privilege User (see §3.1)."],
    ["Envelope", "Every method returns the standard envelope (§5.2). Frappe wraps it as <code>{\"message\": …}</code>."],
    ["Errors", "HTTP status reflects the failure class; body carries a stable <code>error.code</code> used by the UI for messages (§5.3)."],
    ["Files", "CSV exports stream from <code>export.download</code> (<code>text/csv</code>) through the BFF."],
  ])
  o += h2("Data flow between the portal, Frappe and ERPNext")
  o += p("The portal only ever calls <code>galana_portal</code> APIs. Those APIs read/write Galana DocTypes and <b>post accounting entries to ERPNext</b> through standard ERPNext documents, so finance sees the same numbers in ERPNext Accounts and in the portal.")
  o += table(["Business event", "Galana DocType written", "ERPNext accounting effect (via standard documents)"], [
    ["Top-up approved (prepayment received)", "Galana Top Up Request → Approved; Wallet Ledger Entry (credit); Prepaid receipt fields", "<b>Payment Entry</b> (Receive, party = Customer, unallocated ⇒ customer advance). Wallet balance is a projection of the ledger and is reconciled to the advance account."],
    ["Fuel transaction completed", "Fuel Transaction COMPLETED; Ledger Entry (debit); Ticket balance; Dealer Settlement; 2 Credit Notes (under-canopy, contractual)", "<b>Sales Invoice</b> (customer consumption, allocated against the advance) and <b>Purchase Invoice</b> (dealer payable, net of under-canopy discount) created by a background job — see §8.7."],
    ["Settlement marked settled", "Dealer Settlement → SETTLED", "<b>Payment Entry</b> (Pay, party = Supplier) linked to the Purchase Invoice."],
    ["Credit note approved", "Galana Credit Note → Approved", "<b>Sales Invoice (is_return=1)</b> against the customer for the discount value."],
    ["Manual wallet adjustment approved", "Wallet Adjustment → Approved; Ledger Entry", "<b>Journal Entry</b> (customer advance ↔ adjustment account)."],
    ["Reversal approved", "Fuel Transaction → REVERSED; Ledger Entry (credit); Ticket balance restored; Settlement REVERSED; pending Credit Notes voided", "Cancel/return the Sales &amp; Purchase Invoices (credit-note return / cancel per accounting policy)."],
  ])
  o += note("Posting to ERPNext is done <b>after commit</b> in a background job with retry (<code>frappe.enqueue</code>) so that a POS request is never blocked or failed by an accounting-side problem; the Galana DocTypes remain the operational source of truth and store the resulting ERPNext document names (<code>sales_invoice</code>, <code>purchase_invoice</code>, <code>payment_entry</code>). A nightly reconciliation job compares wallet ledger vs GL.", "info")
  o += sequence()
  o += h2("Integration points and external services")
  o += table(["#", "System", "Direction", "Purpose (user story)", "Endpoint (contract)", "Handling"], [
    ["1", "Jaguar", "Inbound webhook + outbound", "Ticket &amp; customer master (US-INT-001..003, 007)", "<code>POST /tickets/validate</code>, <code>GET /tickets/{ref}</code>, <code>/tickets/{ref}/balance</code>, <code>/customers/{id}/vehicles</code>", "Live validation at POS (timeout 4 s, fallback to local ticket copy if Jaguar unreachable and policy allows). Tickets are ingested via <code>JAG-01</code>."],
    ["2", "Jaguar", "Outbound", "Confirm / cancel / reverse redemption (US-INT-004..006)", "<code>POST /redemptions/confirm|cancel|reverse</code>", "Enqueued after commit; retries 5× exponential back-off; final failure raises an Exception Item."],
    ["3", "Jaguar", "Outbound (pull)", "Transaction history for reconciliation (US-INT-008)", "<code>GET /transactions</code>", "Nightly job feeds Reconciliation Level 1/3."],
    ["4", "POS terminal", "Inbound", "Device auth, OTP/QR submit, authorise, complete, cancel, idempotent retry (US-POS-001..007)", "<code>POST /api/method/galana_portal.api.pos.*</code>", "Token auth, device-id binding, Idempotency-Key. See §7.9."],
    ["5", "JPL OMC", "Outbound", "Station status sync (US-ADM-005)", "<code>POST /onboarding/stations/sync</code>", "Queued on station create/update/status change; <code>jpl_sync_status</code> tracks PENDING/SYNCED/FAILED."],
    ["6", "JPL OMC", "Outbound (pull)", "POS device management (US-ADM-006)", "<code>GET /devices</code>", "Optional periodic pull; devices are registered in the portal."],
    ["7", "SMTP / SMS", "Outbound", "Notify makers/checkers, exception notices", "Frappe Email Queue / SMS Settings", "Standard Frappe <b>Notification</b> DocType + Email Queue."],
    ["8", "API Ninjas", "Outbound", "Dashboard quote card", "<code>GET /v2/quotes</code>", "Server-side only; API key in site_config; cached 24 h in Redis; failure returns a static fallback quote."],
  ])
  o += h2("Transaction state machine")
  o += p("The fuel transaction status is a <b>system-driven state machine</b> enforced in the DocType controller (<code>GalanaFuelTransaction.transition()</code>), not a user-facing Frappe Workflow. Every transition writes a row to the child table <code>events</code> (actor, from, to, note, timestamp). Illegal transitions raise <code>ILLEGAL_TRANSITION</code> (HTTP 409).")
  o += stateMachine()
  o += h2("Responsibility split: ERPNext vs custom")
  o += table(["Concern", "Standard ERPNext / Frappe", "Custom (galana_portal)"], [
    ["Customers, suppliers, items, prices", "Customer, Supplier, Item, Price List, Item Price masters and their permissions", "Custom fields (Jaguar ref, tier, product code); EPRA price validation (no overlap, effective dating)"],
    ["Accounting", "GL, Payment Entry, Sales/Purchase Invoice, Journal Entry, period closing", "Mapping rules and posting jobs; reconciliation between wallet ledger and GL"],
    ["Identity & access", "User, Role, User Permission, sessions, API keys, 2FA, password policy", "Portal role set, permission map, scope hooks, segregation-of-duties checks"],
    ["Approvals", "Workflow engine + Workflow Action", "Maker≠checker condition, mandatory rejection reason, wallet posting on approval"],
    ["Audit", "Version, Activity Log, Comment", "Immutable <b>Galana Audit Log</b> with old/new values, IP, device, role, result (incl. failures)"],
    ["Fuel domain", "—", "Station, POS device, ticket, transaction engine, wallet, settlement, credit note, reversal, reconciliation, exception queue"],
    ["Notifications", "Notification, Notification Log, Email Queue", "Counts endpoint and notification rules"],
    ["Reporting", "Report Builder / Query Report", "Purpose-built aggregate queries for the four report tabs + CSV exports"],
  ])

  // ---------------- SECURITY ----------------
  o += h1("Security Model")
  o += h2("Authentication")
  o += table(["Client", "Mechanism", "Details"], [
    ["Portal users (staff, dealers, Jaguar)", "Frappe session (<code>sid</code>)", "<code>auth.login</code> wraps <code>frappe.auth.LoginManager</code>. Passwords follow Frappe policy (min 8, complexity, hashed with Frappe’s PBKDF2/argon). Lock-out after 5 failed attempts (<code>allow_login_after_fail</code>). Session expiry 8 h (<code>session_expiry</code>), idle 2 h. Optional TOTP 2FA for Admin/Finance roles."],
    ["POS terminals", "<code>Authorization: token api_key:api_secret</code> + <code>X-Device-Id</code>", "Each Galana POS Device is linked to a service User with role <i>Galana POS Device</i> (only pos.* methods). The device-id header must match the key’s bound device and the device must be ACTIVE, running an approved software version, at an ACTIVE station."],
    ["Jaguar / JPL webhooks", "Token + HMAC signature", "Service user per partner. Body signed <code>X-Signature: sha256=HMAC(secret, raw_body)</code>; timestamp header rejects replays older than 5 min."],
    ["Service roles", "Extra Frappe Roles", "<code>Galana POS Device</code> (pos.* only), <code>Galana Jaguar Integration</code> (jaguar.* only), <code>Galana JPL Integration</code> (reserved). These roles have no desk access and no other DocType permissions."],
    ["Password reset", "Frappe reset key by email", "Admin ‘reset password’ generates a one-time temporary password and forces change on next login (<code>auth.change_password</code>)."],
  ])
  o += h2("Roles and permission matrix")
  o += p("Portal roles map 1:1 to Frappe Roles. The permission strings below are the <b>exact strings used by the dashboard</b> (<code>src/lib/rbac/roles.ts</code>); the Frappe app keeps the same map in <code>galana_portal/permissions.py</code> and every API checks it with <code>require_permission()</code> (§8.2). Standard DocType permissions (Role Permission Manager) are configured to the minimum needed as a second layer.")
  o += table(["Portal role", "Frappe Role"], ROLES.map((r) => [r, ROLE_LABEL[r]]))
  o += table(["Permission", ...ROLES.map((r) => r.replace(/_/g, " ").replace("STATION DEALER MANAGER", "STATION MGR").replace("OPS FUEL CARD", "OPS"))], allPerms.map((perm) => [c(perm), ...ROLES.map((r) => (ROLE_PERMISSIONS[r].includes(perm) ? "●" : ""))]), { cls: "matrix" })
  o += note("Segregation of duties is enforced <b>server-side</b>, independent of role: a maker can never approve their own top-up, credit note, adjustment or reversal (<code>SEGREGATION_VIOLATION</code>), even if the same person holds both roles.", "warn")
  o += h2("Customer-level data isolation")
  o += ul(["<b>Jaguar customer users</b> carry a Frappe <b>User Permission</b> on <code>Customer</code> (allow = their customer, <code>apply_to_all_doctypes=1</code>). Every list/detail API also adds an explicit filter <code>customer = &lt;scope&gt;</code> — belt and braces, never relying only on hooks.", "In the dashboard the Jaguar role holds only <code>reports:jaguar</code>, so v1 exposes to it: Customer, Vehicles, Wallet summary/statement, Jaguar report and (proposed) Invoices/Payments — all customer-scoped. If Jaguar is later given ticket/transaction/credit-note views, the same scope filter already applies to those list endpoints.", "Requests for a record outside scope return <b>404 NOT_FOUND</b> (not 403) to avoid revealing existence."])
  o += h2("Station / dealer data isolation")
  o += ul(["<b>Station managers</b> have User Permissions on <code>Galana Station</code> (and their <code>Galana Dealer</code>). The portal’s current rule — a user is linked to one station — is stored as <code>User.galana_station</code>.", "Applies to: transactions, dealer settlements, dealer report, POS validate/authorise (station taken from the user, never from the request body).", "POS terminals are scoped to the station of their device record."])
  o += h2("Company / country data isolation")
  o += ul(["The dashboard is single-country (Kenya, KES) today, but every custom DocType carries a mandatory <code>company</code> Link (default from <code>frappe.defaults.get_user_default('Company')</code>) so a second country/company can be onboarded without schema change.", "<b>User Permission on Company</b> restricts a user to their company; <code>permission_query_conditions</code> hooks on every custom DocType append <code>`tabX`.company in (…)</code>.", "Currency, tax and price list are resolved from the Company (<code>default_currency</code>, country). EPRA price lists are per Company (<code>galana_epra_price_list</code>).", "Cross-company references (e.g. a Station of Company A used with a Customer of Company B) are rejected in <code>validate()</code>."])
  o += h2("Validation against unauthorized access")
  o += ol(["Authenticate (session/token) → 401 if absent.", "<code>require_permission(perm)</code> against the role map → 403.", "Resolve record scope (customer / station / company) and query <i>with the scope filter</i> → 404 if outside.", "Validate input (types, ranges, enums, whitelisted sort columns) → 422.", "Check state machine / segregation rules → 409 / 403.", "Write inside <code>frappe.db</code> transaction with row locks where money moves.", "Write an audit entry (success <i>and</i> failure) — failures include the rejected reason."])
  o += note("Never accept <code>station</code>, <code>customer</code>, <code>company</code>, <code>owner</code> or role from the request body when it can be derived from the session. Never build SQL by string concatenation — use <code>frappe.qb</code> or parameterised <code>frappe.db.sql(query, values)</code>.", "warn")
  o += h2("Sensitive data handling")
  o += table(["Data", "Rule"], [
    ["Passwords, API secrets", "Frappe <code>Password</code> fieldtype (encrypted at rest); never returned by any API; API secret shown once at generation."],
    ["Ticket OTP", "Stored as salted hash (<code>otp_hash</code>); OTP is validated by hash compare, never logged, never returned. 5 failed attempts per ticket/hour ⇒ temporary lock and audit entry."],
    ["QR token", "Opaque random token (<code>secrets.token_urlsafe(24)</code>) — compared in constant time; single-ticket scope."],
    ["Settlement bank account", "<code>Data</code> field with <b>read permlevel 1</b> (Finance/Admin only); masked (<code>••••1234</code>) in list APIs."],
    ["PII (email, phone)", "Returned only to roles that manage users/customers; excluded from CSV exports unless the role holds <code>users:manage</code>."],
    ["Audit log", "Insert-only DocType (no write/delete permission for any role incl. System Manager via UI; DB user has no UPDATE/DELETE grant via trigger or app-level guard)."],
    ["CSV export", "Formula-injection guard: cells starting with <code>= + - @</code> are prefixed with <code>'</code>; export actions are themselves audited."],
    ["Transport &amp; headers", "TLS 1.2+, HSTS, <code>Secure; HttpOnly; SameSite=Lax</code> cookies, strict CORS (portal origin only — normally none needed because of the BFF), <code>X-Content-Type-Options</code>."],
    ["Rate limiting", "<code>frappe.rate_limiter</code>: login 10/min/IP, POS validate 30/min/device, exports 5/min/user."],
  ])
  return o
}
