import { tag, E, pageMeta, envelope } from "./lib.mjs"
import { ADM, FM, FC, OPS, STM, JAGR, AUDR, roles, NOTFOUND, VALID, CONFLICT, SOD, SPLIT_READ, X } from "./ex.mjs"
const ALL = roles(ADM, FM, FC, OPS, STM, JAGR, AUDR)

// ============ AUTH ============
tag("AUTH", "Authentication & Profile", "Login, session, profile and password management.")
E({ tag: "AUTH", method: "POST", fn: "auth.login", summary: "Sign in", auth: "Public (rate-limited 10/min/IP)", roles: "Any enabled user", perm: null, scope: "n/a",
  purpose: "Authenticates a user with email + password, starts a Frappe session (<code>sid</code> cookie) and returns the profile the portal needs to render navigation.",
  body: [["email", "string", "R", "User email (case-insensitive)."], ["password", "string", "R", "Plain password over TLS."], ["otp", "string", "O", "TOTP code when 2FA is enabled for the user."]],
  reqEx: { email: "peter.otieno@galana.co.ke", password: "••••••••" },
  resFields: [["user", "object", "", "Same shape as <code>auth.me.data.user</code>."], ["csrf_token", "string", "", "Send as <code>X-Frappe-CSRF-Token</code> on POSTs."], ["landing_path", "string", "", "Where the UI should redirect (role-based)."], ["must_change_password", "boolean", "", "True after admin reset."]],
  example: { user: { name: "peter.otieno@galana.co.ke", full_name: "Peter Otieno", roles: ["Galana Finance Checker"] }, csrf_token: "b9c1…e2", landing_path: "/dashboard", must_change_password: false },
  errors: [["INVALID_CREDENTIALS", "401", "Wrong email/password (message is generic)."], ["ACCOUNT_DISABLED", "403", "User disabled/inactive/suspended."], ["RATE_LIMITED", "429", "Too many attempts; account temporarily locked."]],
  logic: ["Delegate to <code>frappe.auth.LoginManager</code> (password check, lock-out after 5 failures, 2FA).", "Reject users whose <code>enabled = 0</code> or whose portal status is INACTIVE/SUSPENDED (the dashboard re-checks status on every request).", "Landing path: has <code>wallet:view</code> → <code>/dashboard</code>; else <code>pos:validate-ticket</code> → <code>/validate-ticket</code>; else any report permission → <code>/reports</code>; else <code>/transactions</code>.", "Write Audit Log <code>LOGIN</code> (SUCCESS/FAILURE) with IP and user agent."],
  split: [["Password verification, lock-out, 2FA, session creation, cookie", "Portal role/permission list, landing path, audit entry"], ["Password policy", "Status check + must-change-password flag"]] })
E({ tag: "AUTH", method: "POST", fn: "auth.logout", summary: "Sign out", roles: ALL, perm: null, purpose: "Destroys the Frappe session.", example: null, logic: ["Call <code>frappe.local.login_manager.logout()</code>; audit <code>LOGOUT</code>."], split: [["Session destruction"], ["Audit entry"]] })
E({ tag: "AUTH", method: "GET", fn: "auth.me", summary: "Current user, roles, permissions and scope", roles: ALL, perm: null, scope: "The calling user only.",
  purpose: "Returns the profile shown in the topbar plus the permission list the UI uses to show/hide navigation. Called once per session and after any role change.",
  resFields: [["user.name / email / full_name", "string", "", "Identity."], ["user.roles", "array<string>", "", "Frappe portal role names."], ["permissions", "array<string>", "", "Portal permission strings (§3.2) derived from roles."], ["scope.station", "object|null", "", "<code>{name, station_name, status}</code> for station managers."], ["scope.customer", "object|null", "", "Customer for Jaguar users."], ["scope.company", "string", "", "Company name."], ["csrf_token", "string", "", "For POSTs."]],
  example: { user: { name: "peter.otieno@galana.co.ke", email: "peter.otieno@galana.co.ke", full_name: "Peter Otieno", roles: ["Galana Finance Checker"] }, permissions: ["wallet:topup:approve", "wallet:view", "credit-notes:approve", "reports:finance"], scope: { station: null, customer: null, company: "Galana Energies Kenya" }, csrf_token: "b9c1…e2" },
  logic: ["Permissions are computed from the role map in <code>permissions.py</code> — identical to the dashboard’s <code>ROLE_PERMISSIONS</code>.", "Returns 401 if the session is invalid (UI redirects to login)."], split: [["Session &amp; user doc"], ["Role→permission expansion, scope resolution"]] })
E({ tag: "AUTH", method: "POST", fn: "auth.change_password", summary: "Change own password", roles: ALL, perm: null, scope: "The calling user only.",
  purpose: "Lets a user set a new password (required after an admin reset).",
  body: [["old_password", "string", "R", "Current (or temporary) password."], ["new_password", "string", "R", "Must satisfy the site password policy."]], reqEx: { old_password: "Tmp#48213", new_password: "N3w-Str0ng-Pass!" }, example: { changed: true },
  errors: [VALID, ["INVALID_CREDENTIALS", "401", "Old password incorrect."]],
  logic: ["<code>frappe.utils.password.update_password</code> after verifying the old one; enforce <code>frappe.utils.password_strength</code> ≥ 3.", "Clear <code>must_change_password</code>; audit <code>PASSWORD_CHANGED</code>."], split: [["Hashing, strength test"], ["Flag reset, audit"]] })

// ============ DASHBOARD ============
tag("DASH", "Dashboard", "Overview KPIs, consumption trend and the quote card.")
E({ tag: "DASH", method: "GET", fn: "dashboard.summary", summary: "Dashboard overview", roles: roles(ADM, FM, FC), perm: "wallet:view", scope: "Company-wide (finance roles).",
  purpose: "One call that powers the dashboard: KPI cards, transaction status breakdown, top stations and the 5 latest transactions.",
  resFields: [["wallet_balance", "number", "", "Current fuel wallet balance (KES)."], ["total_topups", "number", "", "Sum of approved top-ups (gross, all-time)."], ["mtd_consumption_l", "number", "", "Litres dispensed by COMPLETED transactions since the 1st of the month."], ["completed_transactions", "integer", "", "Count of COMPLETED transactions."], ["pending_reconciliation", "integer", "", "Exception Items in OPEN or IN_PROGRESS."], ["status_breakdown", "array<{status,count}>", "", "Transactions grouped by status (donut chart)."], ["top_stations", "array<{station,station_name,litres,amount}>", "", "Top 5 by litres (COMPLETED)."], ["recent_transactions", "array<Transaction>", "", "Latest 5 (see TXN-01 row shape)."]],
  example: { wallet_balance: 12450000.0, total_topups: 0.0, mtd_consumption_l: 50.0, completed_transactions: 1, pending_reconciliation: 0, status_breakdown: [{ status: "COMPLETED", count: 1 }], top_stations: [{ station: "SW001", station_name: "Galana Westlands", litres: 50.0, amount: 9025.0 }], recent_transactions: [X.txn] },
  logic: ["<b>Wallet balance</b>: sum of <code>Galana Fuel Wallet.balance</code> for the caller’s company (single Jaguar wallet today).", "<b>Total top-ups</b>: <code>SUM(Top Up Request.amount) WHERE status='APPROVED'</code>.", "<b>MTD consumption</b>: <code>SUM(dispensed_qty_l)</code> where status COMPLETED and <code>completed_at</code> ≥ first day of month (Africa/Nairobi).", "Run the 6 aggregates with <code>frappe.qb</code> in one request; cache the whole payload for <b>60 s</b> per company (<code>frappe.cache().hset</code>), invalidated on transaction complete / top-up approve."],
  split: [["Aggregation via <code>frappe.db.get_all(... group_by ...)</code>, Redis cache"], ["KPI definitions, caching keys and invalidation hooks"]] })
E({ tag: "DASH", method: "GET", fn: "dashboard.consumption_trend", summary: "Consumption trend (per day)", roles: roles(ADM, FM, FC), perm: "wallet:view",
  purpose: "Litres dispensed per day for the line chart. Days without activity are returned as zero so the chart is continuous.",
  query: [["days", "integer", "O", "Window length, 7–90. Default 30."]], exQuery: "days=30",
  resFields: [["date", "date", "", "Day (Africa/Nairobi)."], ["litres", "number", "", "Litres dispensed that day."]],
  example: [{ date: "2026-09-21", litres: 0.0 }, { date: "2026-09-22", litres: 50.0 }], rawResponse: envelope([{ date: "2026-09-21", litres: 0.0 }, { date: "2026-09-22", litres: 50.0 }]),
  errors: [VALID], logic: ["Group COMPLETED transactions by <code>DATE(CONVERT_TZ(completed_at, 'UTC', 'Africa/Nairobi'))</code>; left-join a generated date series in Python to fill gaps.", "Cache 5 min."], split: SPLIT_READ })
E({ tag: "DASH", method: "GET", fn: "dashboard.daily_quote", summary: "Daily quote (dashboard card)", roles: ALL, perm: null,
  purpose: "Returns a business-category quote for the welcome banner. The third-party API key is held server-side; the browser never sees it.",
  resFields: [["quote", "string", "", "Quote text (trimmed to 140 chars)."], ["author", "string", "", "Author."], ["category", "string", "", "Requested category (e.g. <code>success</code>)."], ["cached", "boolean", "", "True when served from cache."]],
  example: { quote: "Businesses create real value if they drive the fulfilment for other people.", author: "Kamil Toume", category: "success", cached: true },
  logic: ["Fetch from API Ninjas <code>/v2/quotes?category=…</code> with <code>X-Api-Key</code> from <b>Galana Portal Settings</b>; timeout 3 s.", "Cache in Redis for <b>24 h</b>; if the provider fails, return the last cached quote or a static fallback — this endpoint must <b>never</b> return an error to the UI."], split: [["Redis cache"], ["Provider client, fallback, key storage"]] })

tag("NTF", "Notifications", "Topbar counts and notification feed.")
E({ tag: "NTF", method: "GET", fn: "notifications.counts", summary: "Notification counts for the bell / sidebar", roles: ALL, perm: null, scope: "Counts only records the caller may act on.",
  purpose: "Numbers shown on the notification bell: work waiting for the caller.",
  resFields: [["pending_topups", "integer", "", "Top-ups awaiting approval (Finance Checker)."], ["pending_credit_notes", "integer", "", "Credit notes awaiting approval (Checker)."], ["pending_adjustments", "integer", "", "Adjustments awaiting approval (Checker)."], ["pending_reversals", "integer", "", "Reversals awaiting approval (Checker)."], ["open_exceptions", "integer", "", "OPEN/IN_PROGRESS exception items (roles with exceptions:view)."], ["unread_notifications", "integer", "", "Unread Notification Log rows."], ["total", "integer", "", "Sum of the fields above relevant to the caller."]],
  example: { pending_topups: 1, pending_credit_notes: 2, pending_adjustments: 0, pending_reversals: 1, open_exceptions: 0, unread_notifications: 3, total: 7 },
  logic: ["Each counter is returned only if the caller holds the approving permission (<code>wallet:topup:approve</code>, <code>credit-notes:approve</code>, <code>adjustments:approve</code>, <code>reversals:approve</code>, <code>exceptions:view</code>); otherwise 0.", "Items the caller created themselves are excluded (they cannot approve them).", "Cache 30 s per user."], split: [["<code>Notification Log</code> unread count"], ["Approval counters and exclusion of own items"]] })
E({ tag: "NTF", method: "GET", fn: "notifications.list", summary: "Notification feed", roles: ALL, perm: null, list: true, scope: "Own notifications.",
  purpose: "Paginated list of the caller’s Notification Log entries (approval requests, exception alerts).",
  query: [["unread_only", "boolean", "O", "Default false."]],
  resFields: [["name", "string", "", "Notification Log id."], ["subject", "string", "", "Title."], ["type", "string", "", "Alert | Mention | Assignment | Share."], ["document_type / document_name", "string", "", "Related record (deep link)."], ["read", "boolean", "", ""], ["created_at", "datetime", "", ""]],
  example: { name: "NL-0001", subject: "Top-up TUP-000015 awaits your approval", type: "Alert", document_type: "Galana Top Up Request", document_name: "TUP-000015", read: false, created_at: "2026-09-24T07:05:00Z" },
  logic: ["Standard <code>Notification Log</code> for <code>for_user = session.user</code>; deep link is built by the BFF from <code>document_type</code>."], split: SPLIT_READ })
E({ tag: "NTF", method: "POST", fn: "notifications.mark_read", summary: "Mark notifications as read", roles: ALL, perm: null,
  purpose: "Marks specific notifications (or all) as read.", body: [["names", "array<string>", "O", "Notification Log ids. Omit or send empty with <code>all=true</code>."], ["all", "boolean", "O", "Mark every unread notification."]], reqEx: { names: ["NL-0001"] }, example: { updated: 1 },
  logic: ["Only rows where <code>for_user = session.user</code> are updated (silently ignore others)."], split: [["<code>frappe.desk.doctype.notification_log.notification_log.mark_as_read</code>"], ["Ownership filter"]] })

// ============ CUSTOMERS ============
tag("CUST", "Customers", "Jaguar fleet customers, wallets and vehicles.")
E({ tag: "CUST", method: "GET", fn: "customers.list", summary: "List customers", roles: roles(ADM, FM, FC, JAGR, AUDR), perm: "reports:jaguar | reports:finance", list: true, scope: "Jaguar users: own customer only.",
  purpose: "Customers of the fuel programme with wallet balance and counts (Customers page).",
  query: [["tier", "string", "O", "Exact match on <code>galana_tier</code>."]],
  resFields: [["name", "string", "", "Customer id."], ["customer_name", "string", "", ""], ["tier", "string|null", "", ""], ["jaguar_ref", "string|null", "", ""], ["wallet_balance", "number|null", "", "From Galana Fuel Wallet."], ["vehicle_count", "integer", "", ""], ["ticket_count", "integer", "", ""]],
  example: X.customer,
  logic: ["Filter <code>galana_is_fuel_customer = 1</code> and <code>disabled = 0</code>. Search columns: <code>customer_name</code>, <code>galana_jaguar_ref</code>. Sort whitelist: <code>customer_name</code>, <code>creation</code>.", "Counts via grouped sub-queries (no N+1)."], split: SPLIT_READ })
E({ tag: "CUST", method: "GET", fn: "customers.get", summary: "Customer detail", roles: roles(ADM, FM, FC, JAGR, AUDR), perm: "reports:jaguar | reports:finance",
  purpose: "Customer profile with wallet, vehicles and the 10 most recent tickets (customer detail page).", query: [["name", "string", "R", "Customer id."]], exQuery: "name=CUST-0001",
  resFields: [["…customer fields", "object", "", "As in CUST-01."], ["vehicles", "array<{reg_no, jaguar_vehicle_ref}>", "", ""], ["recent_tickets", "array<Ticket>", "", "10 newest (TKT-01 row shape)."]],
  example: { ...X.customer, vehicles: [{ reg_no: "KDJ 123A", jaguar_vehicle_ref: null }, { reg_no: "KDA 456B", jaguar_vehicle_ref: null }], recent_tickets: [X.ticket] },
  errors: [NOTFOUND], logic: ["Scope: Jaguar users can only read their own customer (404 otherwise)."], split: SPLIT_READ })

// ============ PRODUCTS ============
tag("PROD", "Products, Eligibility & EPRA Prices", "Fuel products, station eligibility and effective-dated pump prices.")
E({ tag: "PROD", method: "GET", fn: "products.list", summary: "List fuel products", roles: ALL, perm: null,
  purpose: "Product picker source (ticket forms, station form, price form).", query: [["category", "string", "O", "PETROLEUM | LPG | LUBRICANT | OTHER."], ["include_disabled", "boolean", "O", "Default false."]],
  resFields: [["item", "string", "", "Item code, e.g. PMS."], ["item_name", "string", "", ""], ["product_code", "string", "", "PMS | AGO | LUBRICANTS | LPG | OTHER."], ["category", "string", "", ""], ["uom", "string", "", "Litre"]],
  example: [{ item: "PMS", item_name: "Petrol (PMS)", product_code: "PMS", category: "PETROLEUM", uom: "Litre" }, { item: "AGO", item_name: "Diesel (AGO)", product_code: "AGO", category: "PETROLEUM", uom: "Litre" }], rawResponse: envelope([{ item: "PMS", item_name: "Petrol (PMS)", product_code: "PMS", category: "PETROLEUM", uom: "Litre" }, { item: "AGO", item_name: "Diesel (AGO)", product_code: "AGO", category: "PETROLEUM", uom: "Litre" }]),
  logic: ["Items with <code>galana_is_fuel_product = 1</code>. Cache 10 min (invalidate on Item save)."], split: SPLIT_READ })
E({ tag: "PROD", method: "GET", fn: "products.eligibility", summary: "Product eligibility check", roles: roles(ADM, OPS, STM, FM, FC, AUDR), perm: "stations:monitor | pos:validate-ticket | wallet:view",
  purpose: "Answers ‘may this station dispense this product, and at what price?’. Used by the station form, POS pre-checks and support staff. Optionally also checks a ticket’s product against the station.",
  query: [["station", "string", "R", "Station code (station managers: forced to their own station)."], ["item", "string", "O", "Fuel product; omit to list all products for the station."], ["ticket", "string", "O", "Ticket no.; adds ticket-level checks."]], exQuery: "station=SW001&item=AGO",
  resFields: [["station / item", "string", "", ""], ["eligible", "boolean", "", "All checks passed."], ["reasons", "array<{code,message}>", "", "Empty when eligible. Codes: <code>STATION_NOT_ACTIVE</code>, <code>PRODUCT_NOT_ENABLED</code>, <code>NO_ACTIVE_PRICE</code>, <code>TICKET_EXPIRED</code>, <code>TICKET_PRODUCT_MISMATCH</code>."], ["price", "object|null", "", "<code>{price_per_litre, valid_from, valid_upto}</code> current EPRA price."]],
  example: { station: "SW001", item: "AGO", eligible: true, reasons: [], price: { price_per_litre: 180.5, valid_from: "2026-09-22", valid_upto: null } },
  errors: [NOTFOUND, VALID],
  logic: ["Eligible ⇔ station.status = ACTIVE ∧ station has <code>Galana Station Product</code> row (<code>is_active</code>) for the item ∧ an <code>Item Price</code> exists in the EPRA price list with <code>valid_from ≤ today ≤ valid_upto or null</code> ∧ (if ticket given) ticket not expired/cancelled and <code>ticket.product = item</code>.", "The <b>same function</b> (<code>eligibility.check()</code>) is called by <code>pos.validate_ticket</code> so UI pre-checks and POS behave identically."], split: [["Item, Item Price, Price List masters"], ["Eligibility function, reason codes"]] })
E({ tag: "PROD", method: "GET", fn: "products.epra_prices", summary: "List EPRA prices", roles: roles(ADM, OPS, STM, AUDR), perm: "stations:monitor | epra-prices:manage",
  purpose: "Current and historical pump price per product (EPRA Prices tab).", query: [["current_only", "boolean", "O", "Only prices valid today."], ["item", "string", "O", "Filter by product."]],
  resFields: [["name", "string", "", "Item Price id."], ["item / item_name", "string", "", ""], ["price_per_litre", "number", "", ""], ["valid_from", "date", "", ""], ["valid_upto", "date|null", "", "Null = currently active."]],
  example: { name: "ITEM-PRICE-0007", item: "AGO", item_name: "Diesel (AGO)", price_per_litre: 180.5, valid_from: "2026-09-22", valid_upto: null }, rawResponse: envelope([{ name: "ITEM-PRICE-0007", item: "AGO", item_name: "Diesel (AGO)", price_per_litre: 180.5, valid_from: "2026-09-22", valid_upto: null }]),
  logic: ["Item Price rows in the company’s <code>galana_is_epra</code> price list, newest first."], split: SPLIT_READ })
E({ tag: "PROD", method: "POST", fn: "products.epra_price_save", summary: "Set EPRA price for a product", roles: OPS, perm: "epra-prices:manage",
  purpose: "Creates a new effective-dated price. The previously active price is closed the day before.",
  body: [["item", "string", "R", "Fuel product."], ["price_per_litre", "number", "R", "&gt; 0, ≤ 1000, 2 dp."], ["valid_from", "date", "O", "Default today; not in the past beyond today."]], reqEx: { item: "AGO", price_per_litre: 181.25, valid_from: "2026-09-25" }, example: { name: "ITEM-PRICE-0008", closed_previous: "ITEM-PRICE-0007" },
  errors: [VALID, ["CONFLICT", "409", "A price with the same valid_from already exists."]],
  logic: ["Reject overlapping intervals; set previous <code>valid_upto = valid_from − 1 day</code>.", "Existing transactions keep their captured <code>unit_tariff</code> — a price change never alters history.", "Audit <code>EPRA_PRICE_UPDATED</code> with old/new values."], split: [["Item Price doc + permissions"], ["Interval logic, previous-price closing, audit"]] })
E({ tag: "PROD", method: "POST", fn: "products.epra_prices_bulk_upload", summary: "Bulk upload EPRA prices (CSV)", roles: OPS, perm: "epra-prices:manage",
  purpose: "Applies many prices from a CSV. Valid rows are applied; invalid rows are reported with line numbers (partial success).",
  body: [["csv", "string", "R", "CSV text. Header: <code>product,price_per_litre,effective_from</code>. Max 500 rows, 256 KB."]], reqEx: { csv: "product,price_per_litre,effective_from\nPMS,196.00,2026-09-25\nAGO,181.25,2026-09-25" }, example: { created: 2, errors: [] },
  errors: [VALID], logic: ["Row-level validation identical to EPRA price save; one DB transaction <i>per row</i> so a bad row does not block others.", "Response <code>errors[]</code>: <code>{line, message}</code>."], split: [["—"], ["CSV parser (<code>frappe.utils.csvutils</code>), per-row validation, audit <code>EPRA_PRICE_UPDATED (source=bulk-upload)</code>"]] })
