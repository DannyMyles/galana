import { h1, h2, h3, p, ul, ol, note, table, c, codeBlock, json } from "./lib.mjs"

export function part8() {
  let o = h1("Implementation Guidance")
  o += h2("Recommended Frappe API patterns")
  o += ul(["<b>One thin whitelisted function per endpoint</b> in <code>galana_portal/api/&lt;module&gt;.py</code>. It only (1) authenticates/authorises, (2) validates input, (3) calls a <b>service function</b> in <code>galana_portal/services/</code>, (4) shapes the response. Business rules live in services and DocType controllers so they are reusable by API, scheduler and tests.", "Use <code>@frappe.whitelist(methods=[\"GET\"])</code> / <code>[\"POST\"]</code> explicitly; never <code>allow_guest=True</code> except <code>auth.login</code> and the signed webhooks (which verify HMAC themselves).", "Read with <code>frappe.get_list</code> (applies role + User Permission checks) or <code>frappe.qb</code> with explicit scope conditions; use <code>frappe.get_all</code> / <code>ignore_permissions=True</code> <b>only</b> inside services after the caller was authorised.", "Write through DocType controllers (<code>doc.insert()</code>, <code>doc.save()</code>) so <code>validate</code>, <code>before_save</code>, <code>track_changes</code> and workflow hooks run. Bulk SQL updates are reserved for reconciliation counters.", "Money moves only in <b>service functions</b> wrapped in one implicit request transaction; on any exception Frappe rolls back. Use <code>frappe.db.savepoint()</code> / <code>rollback(save_point=…)</code> for row-by-row bulk imports.", "Expose no generic <code>/api/resource/Galana …</code> access to portal users: keep the standard REST resource permission for these DocTypes limited to System Admin so the whitelisted API is the only path."])
  o += h2("Whitelisted methods and the endpoint decorator")
  o += p("All endpoints share one decorator that enforces auth, permission, rate limit, envelope, error mapping and request-id logging. This is the single place where the API contract in §5 is implemented.")
  o += codeBlock(`# galana_portal/utils/api.py
import functools, uuid, frappe
from frappe import _
from galana_portal.permissions import has_permission_any
from galana_portal.utils.errors import ApiError, PermissionDenied

def api_endpoint(perm=None, methods=("GET",), rate_limit=None, allow_guest=False):
    def deco(fn):
        @frappe.whitelist(allow_guest=allow_guest, methods=list(methods))
        @functools.wraps(fn)
        def wrapper(**kwargs):
            request_id = frappe.get_request_header("X-Request-Id") or f"req_{uuid.uuid4().hex[:8]}"
            frappe.local.request_id = request_id
            try:
                if not allow_guest and frappe.session.user == "Guest":
                    raise ApiError("AUTH_REQUIRED", 401)
                if perm and not has_permission_any(frappe.session.user, perm):
                    raise PermissionDenied(perm)          # audited FAILURE
                if rate_limit:
                    frappe.rate_limiter.rate_limit(key=f"{fn.__name__}:{frappe.session.user}", limit=rate_limit, seconds=60)
                result = fn(**kwargs)
                return {"success": True, **result, "request_id": request_id} if isinstance(result, dict) and "data" in result \\
                       else {"success": True, "data": result, "request_id": request_id}
            except ApiError as e:
                frappe.local.response["http_status_code"] = e.http_status
                frappe.db.rollback()
                return {"success": False, "error": e.as_dict(), "request_id": request_id}
            except frappe.DoesNotExistError:
                frappe.local.response["http_status_code"] = 404
                return {"success": False, "error": {"code": "NOT_FOUND", "message": _("Record not found")}, "request_id": request_id}
            except Exception:
                frappe.log_error(title=f"API {fn.__name__} [{request_id}]")
                frappe.local.response["http_status_code"] = 500
                return {"success": False, "error": {"code": "INTERNAL_ERROR", "message": _("Unexpected error")}, "request_id": request_id}
        return wrapper
    return deco`, "python")
  o += p("Example of a list endpoint following the pattern (search, filters, whitelisted sort, pagination, scope):")
  o += codeBlock(`# galana_portal/api/stations.py
import frappe
from galana_portal.utils.api import api_endpoint
from galana_portal.utils.listing import paginate, like, clamp_page_size
from galana_portal.utils.scope import station_scope

SORTABLE = {"station_name", "station_code", "region", "status", "creation"}

@api_endpoint(perm=("stations:monitor", "stations:manage"))
def list(page=1, page_size=8, search=None, region=None, status=None, dealer=None, sort_by="creation", sort_order="desc"):
    S = frappe.qb.DocType("Galana Station")
    q = frappe.qb.from_(S).select(S.name, S.station_name, S.region, S.county, S.status, S.dealer, S.jpl_sync_status, S.modified)
    if (scope := station_scope()):            # station managers → their own station; company via User Permission
        q = q.where(S.name.isin(scope))
    if region: q = q.where(S.region == region)
    if status: q = q.where(S.status == status)
    if search: q = q.where((S.station_name.like(like(search))) | (S.station_code.like(like(search))) | (S.county.like(like(search))))
    return paginate(q, S, page, page_size, sort_by, sort_order, SORTABLE,
                    shape=lambda rows: attach_products_and_dealer(rows))      # 2 batched queries, no N+1`, "python")
  o += p("Skeleton of the money-critical endpoint <code>pos.authorise</code> (idempotent, locked, single transaction):")
  o += codeBlock(`# galana_portal/api/pos.py
@api_endpoint(perm="pos:validate-ticket", methods=("POST",), rate_limit=60)
def authorise(ticket, quantity_l):
    key = frappe.get_request_header("Idempotency-Key") or raise_(ApiError("VALIDATION_ERROR", 422, "Idempotency-Key header is required"))
    station = current_station()                                   # from session/device – never from the body
    if (existing := find_existing_transaction(key, ticket)):     # by idempotency_key OR open txn on the ticket
        return existing.as_authorise_result(duplicate=True)

    t = frappe.db.get_value("Galana Fuel Ticket", ticket, ["name","product","remaining_quantity_l","customer","expires_at","status"], as_dict=True, for_update=True)
    settings = get_settings()
    qty = flt(quantity_l, 2)
    checks.station_active(station); checks.quantity(qty, t, settings)
    price = pricing.current_epra_price(t.product, station.company)          # raises BusinessRuleError(NO_PRICE)
    total = flt(qty * price.rate, 2); checks.value(total, settings)
    wallet = wallets.lock_for_customer(t.customer)                            # SELECT ... FOR UPDATE

    txn = frappe.new_doc("Galana Fuel Transaction")
    txn.update(dict(ticket=t.name, station=station.name, authorised_qty_l=qty, unit_tariff=price.rate, idempotency_key=key))
    txn.insert(ignore_permissions=True)
    for to, note in (("TICKET_VALIDATED","Ticket validated"), ("FUEL_AUTHORISATION_PENDING","Checking wallet balance and limits")):
        txn.transition(to, note)
    if flt(wallet.balance) < total:
        txn.transition("FAILED", "ERR_WALLET_INSUFFICIENT_FUNDS: Master allocation limit exceeded.", failure_reason=...)
        exceptions.open(txn, "Insufficient Balance")
        audit.write("TICKET_AUTHORISATION", "Transaction", txn.name, result="FAILURE", reason="Insufficient wallet balance")
        return {"ok": False, "transaction": txn.name, "reason": ...}
    txn.transition("AUTHORISED", "Fuel authorised")
    audit.write("TICKET_AUTHORISATION", "Transaction", txn.name, new_values={"qty": qty, "total": total})
    return {"ok": True, "transaction": txn.name, "duplicate": False, "total_amount_estimate": total}`, "python")
  o += h2("Server-side validation")
  o += ul(["<b>Layer 1 – schema</b>: each endpoint declares its params with a small validator (<code>utils/validate.py</code>: <code>required</code>, <code>enum</code>, <code>number(min,max,dp)</code>, <code>date</code>, <code>str(max)</code>, <code>list_of</code>) that raises <code>VALIDATION_ERROR</code> with <code>details[{field,message}]</code>. Reject unknown enum values, negative/zero amounts, NaN/Infinity.", "<b>Layer 2 – DocType</b>: <code>reqd</code>, <code>unique</code>, <code>options</code> (Select) and Link validation, plus controller <code>validate()</code> for cross-field rules (e.g. <code>remaining ≤ authorised</code>, <code>company</code> consistency).", "<b>Layer 3 – business rules</b> in services: limits, state machine, segregation of duties, eligibility, overlap of EPRA prices, wallet overdraw.", "Validate <b>at the boundary only</b>: never trust the BFF or the UI (the dashboard validates for UX; the API is the authority).", "Normalise input: trim strings, upper-case codes (<code>station_code</code>, <code>reg_no</code>), round money with <code>flt(x, 2)</code>, parse dates in Africa/Nairobi."])
  o += h2("Query and report endpoints")
  o += ul(["Report endpoints (<code>reports.*</code>, <code>dashboard.*</code>, KPI <code>meta.summary</code>) use <b>aggregate SQL via <code>frappe.qb</code></b> (<code>Sum</code>, <code>Count</code>, <code>group_by</code>), never Python loops over documents.", "One request = a bounded number of queries (target ≤ 8) executed sequentially in the same DB connection; results merged in Python.", "Group-by-day charts: <code>DATE(CONVERT_TZ(completed_at,'+00:00','+03:00'))</code>; fill missing days in Python.", "Large exports stream rows with <code>frappe.db.sql(..., as_iterator=True)</code> or chunked <code>get_list</code> (limit 2,000 per chunk) and write directly to the response.", "Optionally register the same queries as Frappe <b>Script/Query Reports</b> (<code>Galana Finance Report</code>, …) so finance can also use them in Desk; both call the shared functions in <code>galana_portal/reports/</code>."])
  o += h2("Pagination and performance considerations")
  o += table(["Topic", "Guidance"], [
    ["Pagination", "Offset pagination is adequate at current volumes (transactions ≤ ~10⁶). For the Audit Log and Ledger (append-only, grows fastest) also support <code>cursor</code> (last <code>creation,name</code>) in a later version to avoid deep offsets."],
    ["Counts", "<code>COUNT(*)</code> uses the same WHERE; for unfiltered huge tables use an approximate cached count (60 s)."],
    ["Indexes", "Create the indexes in §4.6. Composite <code>(station, creation)</code> and <code>(status, creation)</code> serve the most common list filters. Verify with <code>EXPLAIN</code> in QA; avoid leading-wildcard <code>LIKE</code> on large tables — for the audit <code>user</code> search resolve users first, then filter by <code>user IN (…)</code>."],
    ["N+1", "Attach related data with one batched query per relation (<code>IN (…)</code>) — see <code>attach_products_and_dealer</code>."],
    ["Payload size", "List rows return only the columns shown in the UI; detail endpoints return nested data. No endpoint returns unbounded arrays (children capped: events 100, validations 10, recent 5–10)."],
    ["Locking", "Hold row locks for the minimum time: compute first, lock wallet/ticket only around the write; always lock in the same order (ticket → wallet) to avoid deadlocks; retry once on <code>QueryDeadlockError</code>."],
    ["Background work", "Anything not needed for the response (ERPNext invoices, Jaguar confirmation, emails, exports &gt; 10k rows) runs via <code>frappe.enqueue(queue='short'|'default'|'long', enqueue_after_commit=True)</code>."],
    ["Targets", "p95 &lt; 300 ms for list/detail; &lt; 800 ms for <code>pos.complete</code>; dashboard summary &lt; 500 ms uncached."],
  ])
  o += h2("Caching considerations")
  o += table(["Key (Redis)", "Content", "TTL", "Invalidate on"], [
    ["<code>galana:dash:{company}</code>", "dashboard.summary payload", "60 s", "transaction COMPLETED/REVERSED, top-up APPROVED, exception change"],
    ["<code>galana:trend:{company}:{days}</code>", "consumption trend", "300 s", "transaction COMPLETED/REVERSED"],
    ["<code>galana:ntf:{user}</code>", "notification counters", "30 s", "any approval-item create/decision"],
    ["<code>galana:settings</code>", "Portal settings dict", "until change", "settings.save (also process-local cache cleared via <code>frappe.clear_cache</code>)"],
    ["<code>galana:products</code>", "fuel products list", "600 s", "Item save (hook)"],
    ["<code>galana:quote:{category}</code>", "daily quote", "24 h", "—"],
    ["<code>galana:idem:{user}:{key}</code>", "idempotent replays for non-transaction creates", "24 h", "—"],
  ])
  o += ul(["<b>Never cache</b>: wallet balance used for authorisation, ticket remaining quantity, permission decisions of a single request, anything scoped per customer/station unless the scope is in the key.", "Use <code>frappe.cache().hset/hget</code> with company/user in the key; invalidate in <code>doc_events</code> hooks (<code>on_update</code>) — never rely on TTL alone for money screens.", "HTTP caching: none (private, per-user data). The BFF may use Next.js <code>cache: 'no-store'</code> for all portal calls."])
  o += h2("Accounting posting jobs (ERPNext)")
  o += ul(["<code>services/accounting.py</code> exposes <code>post_topup_receipt(top_up)</code>, <code>post_consumption(txn)</code>, <code>post_dealer_payable(settlement)</code>, <code>post_settlement_payment(settlement)</code>, <code>post_credit_note_return(cn)</code>, <code>post_adjustment_journal(adj)</code>, <code>reverse_transaction_postings(txn)</code>.", "Each is idempotent (skips if the link field on the Galana doc is already set), runs as <code>frappe.enqueue(..., enqueue_after_commit=True, retry=3)</code> and records failures in <b>Galana Integration Log</b> and an Exception Item.", "Accounts, cost centre, items and price list come from <b>Galana Portal Settings</b> (no hard-coded account names).", "Invoices are created in the same <b>Company</b> as the source document; posting dates use the business event date (completion / decision date) so period closing is respected."])
  o += h2("Scheduled jobs")
  o += table(["Job", "Schedule", "Purpose"], [
    ["<code>jobs.expire_tickets</code>", "hourly", "ISSUED/PARTIALLY_REDEEMED with <code>expires_at ≤ now</code> ⇒ EXPIRED (audit, system actor)."],
    ["<code>jobs.stale_transactions</code>", "every 10 min", "AUTHORISED/FUELLING_IN_PROGRESS untouched &gt; <code>stale_transaction_minutes</code> ⇒ PENDING_RECONCILIATION + Exception Item."],
    ["<code>jobs.run_reconciliation</code>", "daily 02:00 Africa/Nairobi", "Three-level reconciliation (§7.16 REC-03)."],
    ["<code>jobs.wallet_ledger_assert</code>", "daily 02:30", "Σ ledger = wallet balance; open FINANCIAL exception on drift."],
    ["<code>jobs.retry_integrations</code>", "every 5 min", "Retries Jaguar confirmations/cancellations and JPL syncs with back-off."],
    ["<code>jobs.pull_jaguar_history</code>", "daily 01:30", "Fetch Jaguar transaction history for reconciliation."],
    ["<code>jobs.purge_logs</code>", "weekly", "Integration Log retention (90 d); <b>never</b> purges Audit Log."],
  ])
  o += h2("Error-handling standards")
  o += ul(["Raise <b>typed exceptions</b> (<code>ApiError</code> subclasses: <code>PermissionDenied</code>, <code>SegregationViolation</code>, <code>BusinessRuleError(reason)</code>, <code>IllegalTransition</code>, <code>NotFound</code>, <code>ConflictError</code>) — the decorator maps them to §5.3. Do not use bare <code>frappe.throw</code> in services.", "Messages are <b>user-safe</b> and translated with <code>_()</code>; internals (SQL, stack traces, secrets) go to <b>Error Log</b> only, referenced by <code>request_id</code>.", "A business rejection that is an expected outcome of a POS flow (invalid ticket, insufficient wallet) returns <b>HTTP 200</b> with <code>valid/ok:false</code> + <code>reason</code> so terminals don’t treat it as a transport failure; malformed requests are 4xx.", "Every failed privileged action (denied, segregation violation, illegal transition) writes an <b>Audit Log FAILURE</b> entry before raising.", "On any exception the DB transaction is rolled back; enqueue-after-commit jobs are not queued.", "Integration failures never fail the user’s request — they degrade to queued retries and surface in the Exception queue."])
  o += h2("Naming conventions")
  o += table(["Element", "Convention", "Example"], [
    ["App / module", "<code>galana_portal</code> / ‘Galana Portal’", "—"],
    ["DocType", "Title Case, prefixed ‘Galana ’", "Galana Fuel Transaction"],
    ["Fieldname", "snake_case; Link fields named after the target concept; suffix units (<code>_l</code>, <code>_pct</code>)", "authorised_qty_l, jaguar_discount_pct"],
    ["Custom field on standard DocType", "prefix <code>galana_</code>", "galana_jaguar_ref"],
    ["Status/enum values", "UPPER_SNAKE (identical to the dashboard)", "PENDING_APPROVAL"],
    ["Naming series", "3–4 letter prefix + zero-padded counter", "TXN-.########"],
    ["API module / function", "plural noun module; verb_noun or noun functions; snake_case", "topups.decide, pos.start_fuelling"],
    ["JSON keys", "snake_case; booleans <code>is_*</code>/<code>can_*</code>; datetimes <code>*_at</code>; amounts unsuffixed KES; quantities <code>*_l</code>", "can_decide, created_at, total_amount"],
    ["Permission strings", "<code>module:action</code> (exact dashboard strings)", "wallet:topup:approve"],
    ["Audit actions", "UPPER_SNAKE <code>ENTITY_VERB</code>", "WALLET_TOPUP_APPROVED"],
    ["Python", "PEP 8, type hints on services, docstring on every whitelisted function (becomes API docs)", "—"],
  ])
  o += h2("Recommended folder / module structure")
  o += codeBlock(`galana_portal/                         # bench get-app galana_portal
├── hooks.py                            # doc_events, scheduler_events, permission_query_conditions, has_permission, fixtures
├── permissions.py                      # ROLE_PERMISSIONS map, has_permission_any(), scope resolvers
├── api/                                # thin @api_endpoint functions (contract of §7)
│   ├── auth.py  dashboard.py  notifications.py  customers.py  products.py
│   ├── stations.py  dealers.py  pos_devices.py  tickets.py  pos.py
│   ├── transactions.py  exceptions.py  wallet.py  topups.py  reversals.py
│   ├── settlements.py  creditnotes.py  adjustments.py  reconciliation.py
│   ├── accounting.py  reports.py  export.py  users.py  audit.py  settings.py
│   ├── integrations.py  jaguar.py
├── services/                           # business logic (no HTTP concerns)
│   ├── transactions.py  wallets.py  ledger.py  pricing.py  eligibility.py
│   ├── settlements.py  credit_notes.py  reversals.py  reconciliation.py
│   ├── accounting.py  approvals.py  notifications.py  audit.py
├── integrations/                       # outbound clients with retry & logging
│   ├── jaguar.py  jpl.py  quotes.py  hmac.py
├── jobs/                               # scheduled/background jobs
│   ├── expire_tickets.py  stale_transactions.py  run_reconciliation.py  retry_integrations.py
├── reports/                            # shared aggregate queries (API + Query Reports)
├── utils/                              # api.py, errors.py, listing.py, validate.py, scope.py, csv.py, money.py
├── galana_portal/                      # module folder (Frappe convention)
│   ├── doctype/
│   │   ├── galana_station/  galana_station_product/  galana_dealer/  galana_pos_device/
│   │   ├── galana_fuel_ticket/  galana_ticket_validation/  galana_fuel_transaction/  galana_transaction_event/
│   │   ├── galana_fuel_wallet/  galana_wallet_ledger_entry/  galana_top_up_request/
│   │   ├── galana_wallet_adjustment/  galana_credit_note/  galana_transaction_reversal/
│   │   ├── galana_dealer_settlement/  galana_reconciliation_record/  galana_exception_item/
│   │   ├── galana_audit_log/  galana_integration_log/  galana_approved_software_version/
│   │   └── galana_portal_settings/
│   └── workflow/                       # workflow JSON fixtures
├── fixtures/                           # custom_field.json, role.json, workflow.json, notification.json, price_list.json
├── patches/                            # data migrations (v1_0/…)
├── tests/                              # unit + API tests (§8.12)
└── public/ · templates/ · config/ · www/    # unused (headless backend)`, "tree")
  o += h2("Testing and delivery")
  o += ul(["<b>Unit tests</b> (<code>frappe.tests.utils.FrappeTestCase</code>) for: state machine (all legal/illegal transitions), money maths (rounding, discounts), wallet ledger (locking, overdraw), eligibility, segregation of duties, idempotency (same key twice ⇒ one transaction).", "<b>API tests</b> per endpoint: happy path, each documented error code, permission matrix (each role × each endpoint = allowed/denied), scope isolation (customer A cannot read customer B; station manager cannot read another station), pagination/sort whitelist.", "<b>Concurrency test</b>: two simultaneous <code>pos.complete</code>/<code>topups.decide</code> calls — exactly one succeeds, wallet consistent.", "<b>Fixtures &amp; migrations</b>: Roles, Custom Fields, Workflows, Notifications and the EPRA Price List ship as fixtures; schema changes via <code>bench migrate</code>; seed data (demo ticket GTK-001234, OTP 123456, QR-GTK-001234) only in a <code>bench execute galana_portal.demo.seed</code> command, never in production.", "<b>Environments</b>: local bench, staging (mirrors production incl. Jaguar/JPL sandboxes), production. Feature flags via Portal Settings.", "<b>Observability</b>: request_id in logs, Error Log alerts, Integration Log dashboard, slow query log (&gt; 500 ms)."])
  return o
}

export function appendices(endpoints, openapiFragment) {
  let o = h1("Appendices")
  o += h2("Status enumerations")
  o += table(["Enum", "Values"], [
    ["Transaction status", "INITIATED, TICKET_VALIDATED, FUEL_AUTHORISATION_PENDING, AUTHORISED, FUELLING_IN_PROGRESS, COMPLETED, REJECTED, CANCELLED, EXPIRED, FAILED, REVERSED, PENDING_RECONCILIATION"],
    ["Ticket status", "ISSUED, PARTIALLY_REDEEMED, REDEEMED, EXPIRED, CANCELLED"],
    ["Station status", "ACTIVE, SUSPENDED, DEACTIVATED"],
    ["POS device status", "ACTIVE, INACTIVE, DECOMMISSIONED"],
    ["User status", "ACTIVE, INACTIVE, SUSPENDED"],
    ["Top-up / adjustment / reversal", "PENDING_APPROVAL, APPROVED, REJECTED"],
    ["Credit note status / type", "PENDING, APPROVED, REJECTED / MANUAL, UNDER_CANOPY, CONTRACTUAL"],
    ["Settlement status", "PENDING, SETTLED, REVERSED"],
    ["Reconciliation level / status", "TICKET, TRANSACTION, FINANCIAL / MATCHED, EXCEPTION, RESOLVED"],
    ["Exception status", "OPEN, IN_PROGRESS, RESOLVED"],
    ["JPL / Jaguar sync", "NOT_SYNCED, PENDING, SYNCED, FAILED"],
    ["Wallet direction", "CREDIT, DEBIT"],
    ["Validation mode", "OTP, QR_CODE"],
  ])
  o += h2("Audit action catalogue")
  o += p("Actions already emitted by the dashboard; the Frappe backend must emit the same names so the Audit Log page and CSV export are unchanged.")
  o += table(["Area", "Actions"], [
    ["Tickets & POS", "TICKET_VALIDATION, TICKET_AUTHORISATION, FUELLING_STARTED, TRANSACTION_COMPLETED, TRANSACTION_CANCELLED"],
    ["Wallet & finance", "WALLET_TOPUP_REQUESTED, WALLET_TOPUP_APPROVED, WALLET_TOPUP_REJECTED, ADJUSTMENT_REQUESTED, ADJUSTMENT_APPROVED, ADJUSTMENT_REJECTED, CREDIT_NOTE_RECORDED, CREDIT_NOTE_APPROVED, CREDIT_NOTE_REJECTED, SETTLEMENT_SETTLED"],
    ["Reversals & reconciliation", "REVERSAL_REQUESTED, REVERSAL_APPROVED, REVERSAL_REJECTED, RECONCILIATION_CHECK_RUN, RECONCILIATION_EXCEPTION_RESOLVED"],
    ["Master data", "STATION_CREATED, STATION_UPDATED, STATION_STATUS_CHANGED, STATION_BULK_UPLOAD, DEALER_CREATED, DEALER_UPDATED, POS_DEVICE_REGISTERED, POS_DEVICE_STATUS_CHANGED, SOFTWARE_VERSION_APPROVED, SOFTWARE_VERSION_REVOKED, EPRA_PRICE_UPDATED"],
    ["Administration", "USER_CREATED, USER_UPDATED, USER_STATUS_CHANGED, USER_PASSWORD_RESET, SETTINGS_UPDATED, EXPORT"],
    ["New in the Frappe build", "LOGIN, LOGOUT, PASSWORD_CHANGED, EXCEPTION_ACTION"],
  ])
  o += h2("Notification rules")
  o += table(["Event", "Recipients", "Channel", "Type"], [
    ["Top-up / credit note / adjustment / reversal created", "All users with the approving role (excluding the maker)", "Notification Log + email", "Alert"],
    ["Approval decision", "Maker", "Notification Log + email", "Alert"],
    ["Exception item created (FAILED / ambiguous)", "Ops, Finance Maker/Checker", "Notification Log", "Alert"],
    ["Exception ‘Notify’ action", "Top-up maker of the customer", "Email", "Alert"],
    ["Integration retries exhausted", "System Admin", "Email", "Alert"],
    ["Station status changed / JPL sync FAILED", "Ops, Admin", "Notification Log", "Alert"],
  ])
  o += h2("Configuration keys")
  o += table(["Where", "Key", "Purpose"], [
    ["site_config.json", "<code>galana_hmac_secrets</code> {jaguar, jpl}", "Webhook HMAC secrets"],
    ["site_config.json", "<code>session_expiry</code>, <code>session_expiry_mobile</code>", "8h / 2h idle"],
    ["site_config.json", "<code>allow_cors</code> (unset), <code>host_name</code>", "Public URL; CORS off (BFF)"],
    ["Portal .env (Next.js)", "<code>FRAPPE_BASE_URL</code>, <code>FRAPPE_INTERNAL_URL</code>", "Where the BFF calls Frappe"],
    ["Portal .env (Next.js)", "<code>SESSION_COOKIE_DOMAIN</code>", "Cookie domain for the sid replay"],
    ["Galana Portal Settings", "See §4.3", "Business rules and integration credentials"],
  ])
  o += h2("OpenAPI 3.0 file")
  o += p("A complete machine-readable <b>OpenAPI 3.0.3</b> description of all " + endpoints.length + " endpoints is delivered with this document as <code>Galana-Portal-OpenAPI.json</code> (importable into Swagger UI, Postman or Insomnia). Fragment for one operation:")
  o += codeBlock(openapiFragment, "json")
  o += h2("Assumptions and open questions")
  o += ol(["<b>Jaguar and JPL OMC payloads</b> are specified only at contract-inventory level (17 endpoints). Exact request/response schemas, authentication and SLAs must be confirmed with each partner before <code>integrations/jaguar.py</code> and <code>integrations/jpl.py</code> are finalised. The inbound webhook shapes in §7.22 are a proposal.", "<b>Single wallet</b>: the current dashboard operates on one programme wallet (the first wallet). The spec models one wallet per Customer and lets endpoints accept an optional <code>customer</code>; confirm whether Galana will onboard customers other than Jaguar.", "<b>Ledger vs ERPNext</b>: the wallet ledger is the operational source of truth; ERPNext receives derived postings. Finance must approve the account mapping (advance, payable, discount, adjustment accounts) and whether consumption is invoiced per transaction or in a daily batch.", "<b>Funds reservation</b>: the dashboard checks balance at authorisation but debits at completion (no hold). If concurrent authorisations must be prevented from over-committing the wallet, add a <code>reserved_amount</code> to the wallet — flagged as an optional enhancement.", "<b>LPG, orders, deliveries, statements</b> are not in the current UI (see §1.3). Statement endpoints are included as <b>Proposed</b>; LPG needs only master data; orders/deliveries would require new screens and DocTypes if the business wants them.", "<b>Multi-company / country</b>: the <code>company</code> field and scope hooks are specified now; only Kenya/KES is exercised by the dashboard.", "<b>OTP delivery</b>: Jaguar generates and delivers OTPs; Galana stores only a hash. If Galana must send OTP by SMS, add an SMS Settings integration and a <code>tickets.resend_otp</code> endpoint.", "<b>Frappe/ERPNext version</b>: written for v15 LTS (<code>frappe.qb</code>, <code>methods=[…]</code> in <code>@frappe.whitelist</code>, rate limiter); adjust decorators if v14 is used."])
  return o
}
