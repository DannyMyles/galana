import { h1, h2, h3, p, ul, note, table, c } from "./lib.mjs"
import { er } from "./diagrams.mjs"
import { ROLE_PERMISSIONS, ROLES } from "./rbac.mjs"

const Y = "<b>Yes</b>"
// field row: [fieldname, fieldtype, options, reqd, notes]
const fieldTable = (rows) => table(["Fieldname", "Fieldtype", "Options / Link", "Reqd", "Notes"], rows.map(([a, b, o, r, n]) => [c(a), `<span class="type">${b}</span>`, o ? c(o.replace(/\\n/g, " · ")) : "", r ? Y : "", n ?? ""]), { cls: "fields" })

function dt({ name, kind = "Standard DocType", naming, meta, purpose, fields, child }) {
  let o = `<section class="dt"><h3>${name}</h3>`
  o += table(["Property", "Value"], [["Type", kind], ["Naming", naming], ["Settings", meta]], { cls: "kv" })
  o += p(purpose)
  o += fieldTable(fields)
  if (child) o += child
  return o + "</section>"
}

export function part2() {
  let o = h1("Frappe DocTypes")
  o += h2("Standard ERPNext / Frappe DocTypes used")
  o += table(["DocType", "Module", "Used for", "Fields / behaviour relied on"], [
    ["Company", "Setup", "Legal entity / country boundary; default currency (KES) and accounts", "<code>company_name</code>, <code>country</code>, <code>default_currency</code>, default receivable/payable accounts"],
    ["Customer", "Selling", "Jaguar (and other fleet) customers", "<code>customer_name</code>, <code>customer_group</code>, <code>default_currency</code>, <code>disabled</code> + custom fields (§4.2)"],
    ["Supplier", "Buying", "Fuel dealers as payees of settlements", "<code>supplier_name</code>, <code>supplier_group</code>, <code>disabled</code> + <code>galana_dealer</code>"],
    ["Item", "Stock", "Fuel products: Petrol (PMS), Diesel (AGO), Lubricants (LPG-ready)", "<code>item_code</code>, <code>item_name</code>, <code>stock_uom</code> = Litre, <code>is_stock_item</code> = 0 (service-like), <code>disabled</code> + product custom fields"],
    ["Price List / Item Price", "Stock", "EPRA pump price per product (effective-dated)", "<code>Price List</code> ‘EPRA Pump Price’ (selling, per company); <code>Item Price.price_list_rate</code>, <code>valid_from</code>, <code>valid_upto</code>"],
    ["UOM", "Setup", "Litre", "—"],
    ["Account, GL Entry, Cost Center", "Accounts", "Customer advances, dealer payables, discount &amp; adjustment accounts", "Accounts referenced from <b>Galana Portal Settings</b>"],
    ["Payment Entry", "Accounts", "Prepayment receipt (top-up) and dealer settlement payment", "<code>payment_type</code>, <code>party_type</code>, <code>party</code>, <code>paid_amount</code>, <code>reference_no</code>, <code>reference_date</code> + Galana link fields"],
    ["Sales Invoice", "Accounts", "Jaguar consumption invoice; credit-note returns (<code>is_return</code>)", "<code>customer</code>, <code>items</code>, <code>is_return</code>, <code>return_against</code> + Galana link fields"],
    ["Purchase Invoice", "Accounts", "Dealer payable per settlement", "<code>supplier</code>, <code>items</code>, <code>bill_no</code> + <code>galana_settlement</code>"],
    ["Journal Entry", "Accounts", "Manual wallet adjustments", "<code>accounts</code> child table"],
    ["Mode of Payment / Bank Account", "Accounts", "Funding account of top-ups; dealer settlement account", "—"],
    ["User", "Core", "All portal users (staff, dealers, customers, service users)", "<code>email</code>, <code>full_name</code>, <code>mobile_no</code>, <code>enabled</code>, roles + <code>galana_station</code>, <code>galana_customer</code>"],
    ["Role / Has Role", "Core", "The 7 portal roles + POS Device service role", "See §3.2"],
    ["User Permission", "Core", "Row-level isolation by Customer / Galana Station / Company", "<code>allow</code>, <code>for_value</code>, <code>apply_to_all_doctypes</code>"],
    ["Workflow / Workflow State / Workflow Action", "Workflow", "Maker–checker approvals", "§4.4"],
    ["Notification / Notification Log / Email Queue", "Email", "Approval requests, exception alerts, unread counts", "Events: New, Value Change, Custom"],
    ["Version / Activity Log / Comment", "Core", "Framework change history (complements the Galana Audit Log)", "<code>track_changes = 1</code> on all custom DocTypes"],
    ["Scheduled Job Type / RQ Job / Error Log", "Core", "Reconciliation, expiry, retry jobs and diagnostics", "§8.8"],
    ["File", "Core", "Bulk-upload CSV attachments (optional retention)", "private files only"],
    ["Address / Contact", "Contacts", "Optional richer station/dealer contact data", "Optional; portal stores flat contact fields on the Galana DocTypes"],
  ])
  o += note("<b>LPG readiness.</b> Petroleum (PMS/AGO) is the only product family in the dashboard today. Because products are ERPNext <code>Item</code>s classified by <code>galana_product_category</code> (PETROLEUM / LPG / LUBRICANT / OTHER) and stations declare eligible items in <code>Galana Station Product</code>, adding LPG later needs data (Items, price list rows, station eligibility) — not new DocTypes or endpoints. If LPG is dispensed by unit weight (kg) instead of litres, add <code>stock_uom</code> per item and store <code>uom</code> on ticket/transaction (field reserved in §4.3).", "info")

  o += h2("Custom fields on standard DocTypes")
  o += p("Created through <b>Custom Field</b> fixtures in <code>galana_portal/fixtures/custom_field.json</code> (module ‘Galana Portal’) so they deploy with <code>bench migrate</code>.")
  o += table(["DocType", "Fieldname", "Label", "Fieldtype", "Options", "Notes"], ((rows) => rows.map((r) => r.map((x) => x.replace(/\\n/g, " · "))))([
    ["Customer", "galana_jaguar_ref", "Jaguar Account Ref", "Data", "", "Unique; maps to Jaguar’s external customer id"],
    ["Customer", "galana_tier", "Customer Tier", "Data", "", "e.g. ‘Tier-1 Fleet Corporate’"],
    ["Customer", "galana_is_fuel_customer", "Fuel Programme Customer", "Check", "", "Only these customers appear in portal customer lists"],
    ["Customer", "galana_fuel_wallet", "Fuel Wallet", "Link", "Galana Fuel Wallet", "Read-only; set when the wallet is created"],
    ["Supplier", "galana_dealer", "Galana Dealer", "Link", "Galana Dealer", "Read-only back-link"],
    ["Item", "galana_is_fuel_product", "Fuel Programme Product", "Check", "", "Filters product pickers"],
    ["Item", "galana_fuel_product_code", "Fuel Product Code", "Select", "PMS\\nAGO\\nLUBRICANTS\\nLPG\\nOTHER", "Unique among fuel products"],
    ["Item", "galana_product_category", "Product Category", "Select", "PETROLEUM\\nLPG\\nLUBRICANT\\nOTHER", "Drives eligibility &amp; reporting"],
    ["Price List", "galana_is_epra", "Is EPRA Pump Price List", "Check", "", "Exactly one per Company"],
    ["User", "galana_station", "Galana Station", "Link", "Galana Station", "Station managers; also creates a User Permission"],
    ["User", "galana_customer", "Galana Customer", "Link", "Customer", "Jaguar customer users; also creates a User Permission"],
    ["Sales Invoice", "galana_transaction", "Galana Fuel Transaction", "Link", "Galana Fuel Transaction", "Read-only"],
    ["Sales Invoice", "galana_credit_note", "Galana Credit Note", "Link", "Galana Credit Note", "Read-only; set on return invoices"],
    ["Purchase Invoice", "galana_settlement", "Galana Dealer Settlement", "Link", "Galana Dealer Settlement", "Read-only"],
    ["Payment Entry", "galana_top_up_request", "Galana Top-Up Request", "Link", "Galana Top Up Request", "Read-only"],
    ["Payment Entry", "galana_settlement", "Galana Dealer Settlement", "Link", "Galana Dealer Settlement", "Read-only"],
    ["Journal Entry", "galana_wallet_adjustment", "Galana Wallet Adjustment", "Link", "Galana Wallet Adjustment", "Read-only"],
  ]))

  o += h2("Custom DocTypes (module: Galana Portal)")
  o += p("All custom DocTypes: <code>track_changes = 1</code>, <code>company</code> Link (mandatory, defaulted), standard <code>owner</code>/<code>creation</code>/<code>modified</code>. Status/enum values are stored <b>exactly as the dashboard uses them</b> (UPPER_SNAKE) so no translation layer is required. <i>Reqd</i> = mandatory in the DocType.")
  o += er()

  o += dt({ name: "Galana Portal Settings", kind: "Custom DocType (Single)", naming: "Single", meta: "issingle = 1; read/write: Galana System Admin only", purpose: "Business rules and integration configuration (System Settings page). Mirrors the dashboard Settings form and adds integration credentials.", fields: [
    ["max_quantity_per_txn_l", "Float", "", 1, "Default 500. Per-transaction litre limit (US-TXN-006)"],
    ["max_value_per_txn", "Currency", "", 1, "Default 200000 KES"],
    ["under_canopy_discount_pct", "Percent", "", 1, "Default 1.5 — reduces dealer payable"],
    ["jaguar_discount_pct", "Percent", "", 1, "Default 2 — raised as credit note to Jaguar"],
    ["stale_transaction_minutes", "Int", "", 1, "Default 30 — reconciliation stale threshold"],
    ["otp_max_attempts", "Int", "", 1, "Default 5 per ticket per hour"],
    ["customer_advance_account", "Link", "Account", 1, "Receivable/advance account for prepayments"],
    ["dealer_payable_account", "Link", "Account", 1, "Creditors account for dealer settlements"],
    ["discount_account", "Link", "Account", 1, "Contractual/under-canopy discount expense"],
    ["adjustment_account", "Link", "Account", 1, "Counter-account for manual adjustments"],
    ["jaguar_api_base_url / jaguar_api_key", "Data / Password", "", 0, "Outbound integration credentials"],
    ["jpl_api_base_url / jpl_api_key", "Data / Password", "", 0, "Outbound integration credentials"],
    ["quote_api_url / quote_api_key", "Data / Password", "", 0, "Dashboard quote provider; key never leaves the server"],
  ] })
  o += dt({ name: "Galana Dealer", kind: "Custom DocType", naming: "Series <code>DLR-.#####</code>", meta: "search_fields: dealer_name; title_field: dealer_name", purpose: "Station dealer / operator. On insert, a matching <code>Supplier</code> is created (or linked) so settlements can be posted as Purchase Invoices.", fields: [
    ["dealer_name", "Data", "", 1, "Unique per company"],
    ["supplier", "Link", "Supplier", 1, "Auto-created; read-only"],
    ["contact_name", "Data", "", 0, ""],
    ["contact_phone", "Data", "Phone", 0, ""],
    ["contact_email", "Data", "Email", 0, "Validated"],
    ["settlement_account", "Data", "", 0, "permlevel 1 (Finance/Admin); masked in list APIs"],
    ["disabled", "Check", "", 0, "Default 0"],
    ["company", "Link", "Company", 1, ""],
  ] })
  o += dt({ name: "Galana Station", kind: "Custom DocType", naming: "<code>field:station_code</code> (e.g. SW001)", meta: "search_fields: station_name, region, county; indexes: (status), (region, county)", purpose: "Fuel station master data, product eligibility and JPL OMC sync state.", fields: [
    ["station_code", "Data", "", 1, "Unique; becomes the document <code>name</code>"],
    ["station_name", "Data", "", 1, ""],
    ["region", "Data", "", 1, ""],
    ["county", "Data", "", 1, ""],
    ["address", "Small Text", "", 0, ""],
    ["latitude / longitude", "Float", "", 0, "Precision 6; -90..90 / -180..180"],
    ["status", "Select", "ACTIVE\\nSUSPENDED\\nDEACTIVATED", 1, "Default ACTIVE; transitions: ACTIVE↔SUSPENDED, →DEACTIVATED, DEACTIVATED→ACTIVE"],
    ["dealer", "Link", "Galana Dealer", 0, ""],
    ["contact_name / contact_phone / contact_email", "Data", "", 0, ""],
    ["jpl_station_ref", "Data", "", 0, "Unique; external JPL id"],
    ["jpl_sync_status", "Select", "NOT_SYNCED\\nPENDING\\nSYNCED\\nFAILED", 0, "Read-only; default NOT_SYNCED"],
    ["jpl_synced_at", "Datetime", "", 0, "Read-only"],
    ["products", "Table", "Galana Station Product", 0, "Eligible products"],
    ["company", "Link", "Company", 1, ""],
  ], child: `<h4>Child table: Galana Station Product</h4>` + fieldTable([["item", "Link", "Item", 1, "Fuel product (galana_is_fuel_product = 1); unique per station"], ["is_active", "Check", "", 0, "Default 1"]]) })
  o += dt({ name: "Galana POS Device", kind: "Custom DocType", naming: "<code>field:device_id</code>", meta: "indexes: (station), (status)", purpose: "Registered POS terminal. Linked to a service User that holds the terminal’s API key/secret.", fields: [
    ["device_id", "Data", "", 1, "Unique, e.g. SW-POS-008"],
    ["station", "Link", "Galana Station", 1, ""],
    ["software_version", "Data", "", 0, "Compared with Galana Approved Software Version"],
    ["status", "Select", "ACTIVE\\nINACTIVE\\nDECOMMISSIONED", 1, "Default ACTIVE"],
    ["last_seen_at", "Datetime", "", 0, "Updated by <code>pos.heartbeat</code>; Online if &lt; 15 min"],
    ["api_user", "Link", "User", 0, "Service user (role Galana POS Device)"],
    ["company", "Link", "Company", 1, ""],
  ] })
  o += dt({ name: "Galana Approved Software Version", kind: "Custom DocType", naming: "<code>field:version</code>", meta: "", purpose: "Whitelist of POS software builds allowed to transact.", fields: [["version", "Data", "", 1, "Unique, e.g. GTK-V2.4"], ["notes", "Small Text", "", 0, ""]] })
  o += dt({ name: "Galana Vehicle", kind: "Custom DocType", naming: "<code>field:reg_no</code>", meta: "", purpose: "Fleet vehicle registered to a customer (redemption is validated against the vehicle).", fields: [["reg_no", "Data", "", 1, "Unique, normalised upper-case, e.g. KDJ 123A"], ["customer", "Link", "Customer", 1, ""], ["jaguar_vehicle_ref", "Data", "", 0, ""], ["disabled", "Check", "", 0, ""]] })
  o += dt({ name: "Galana Fuel Wallet", kind: "Custom DocType", naming: "Series <code>WAL-.#####</code>", meta: "one wallet per customer (unique)", purpose: "Prepaid fuel wallet. <code>balance</code> is a denormalised projection maintained <b>only</b> by the ledger service inside the same DB transaction as each ledger entry.", fields: [
    ["customer", "Link", "Customer", 1, "Unique"],
    ["currency", "Link", "Currency", 1, "KES"],
    ["balance", "Currency", "", 1, "Read-only; never edited via UI/API directly"],
    ["last_ledger_entry", "Link", "Galana Wallet Ledger Entry", 0, "Read-only"],
    ["company", "Link", "Company", 1, ""],
  ] })
  o += dt({ name: "Galana Wallet Ledger Entry", kind: "Custom DocType (immutable)", naming: "Series <code>LED-.########</code>", meta: "insert-only; index (wallet, posting_datetime)", purpose: "Append-only movement log of the wallet. Statement and reconciliation are built from it.", fields: [
    ["wallet", "Link", "Galana Fuel Wallet", 1, ""],
    ["posting_datetime", "Datetime", "", 1, ""],
    ["direction", "Select", "CREDIT\\nDEBIT", 1, ""],
    ["amount", "Currency", "", 1, "&gt; 0"],
    ["balance_after", "Currency", "", 1, "Wallet balance after this entry"],
    ["source_doctype", "Link", "DocType", 1, "Top Up Request / Fuel Transaction / Reversal / Wallet Adjustment"],
    ["source_name", "Dynamic Link", "source_doctype", 1, ""],
    ["remarks", "Small Text", "", 0, ""],
    ["company", "Link", "Company", 1, ""],
  ] })
  o += dt({ name: "Galana Top Up Request", kind: "Custom DocType (Workflow)", naming: "Series <code>TUP-.######</code>", meta: "workflow_state_field = status; indexes: (status)", purpose: "Maker–checker prepayment to the Jaguar fuel wallet. On approval the full gross amount credits the wallet (discounts are separate credit notes).", fields: [
    ["wallet", "Link", "Galana Fuel Wallet", 1, ""],
    ["customer", "Link", "Customer", 0, "fetch_from wallet.customer"],
    ["funding_account", "Data", "", 1, "e.g. ‘KES 1234567890 (Jaguar)’"],
    ["amount", "Currency", "", 1, "&gt; 0"],
    ["reference", "Data", "", 1, "Bank / payment reference; unique per wallet"],
    ["remarks", "Small Text", "", 0, ""],
    ["status", "Select", "PENDING_APPROVAL\\nAPPROVED\\nREJECTED", 1, "Workflow state; default PENDING_APPROVAL"],
    ["maker", "Link", "User", 1, "Defaults to session user; read-only"],
    ["checker", "Link", "User", 0, "Set on decision; must differ from maker"],
    ["checker_comment", "Small Text", "", 0, "Mandatory when rejecting"],
    ["decided_at", "Datetime", "", 0, ""],
    ["payment_entry", "Link", "Payment Entry", 0, "Read-only; created on approval"],
    ["ledger_entry", "Link", "Galana Wallet Ledger Entry", 0, "Read-only"],
    ["company", "Link", "Company", 1, ""],
  ] })
  o += dt({ name: "Galana Fuel Ticket", kind: "Custom DocType", naming: "<code>field:ticket_no</code> (Jaguar number, e.g. GTK-001234)", meta: "indexes: (status), (expires_at)", purpose: "Fuel entitlement issued by Jaguar. Ingested via <code>JAG-01</code>; redeemed at POS.", fields: [
    ["ticket_no", "Data", "", 1, "Unique"],
    ["customer", "Link", "Customer", 1, ""],
    ["vehicle", "Link", "Galana Vehicle", 0, ""],
    ["product", "Link", "Item", 1, ""],
    ["uom", "Link", "UOM", 0, "Default Litre (LPG readiness)"],
    ["authorised_quantity_l", "Float", "", 1, "&gt; 0"],
    ["remaining_quantity_l", "Float", "", 1, "0 ≤ remaining ≤ authorised"],
    ["otp_hash", "Data", "", 0, "permlevel 9 (hidden from all UI roles); salted hash"],
    ["qr_code_token", "Data", "", 0, "Unique, permlevel 9"],
    ["status", "Select", "ISSUED\\nPARTIALLY_REDEEMED\\nREDEEMED\\nEXPIRED\\nCANCELLED", 1, "Default ISSUED"],
    ["expires_at", "Datetime", "", 1, ""],
    ["jaguar_ref", "Data", "", 0, "Unique external id"],
    ["company", "Link", "Company", 1, ""],
  ] })
  o += dt({ name: "Galana Ticket Validation", kind: "Custom DocType (insert-only)", naming: "Autoname <code>hash</code>", meta: "index: (ticket)", purpose: "Every OTP/QR validation attempt, valid or not (US-TKT-*).", fields: [
    ["ticket", "Link", "Galana Fuel Ticket", 1, ""], ["mode", "Select", "OTP\\nQR_CODE", 1, ""], ["station", "Link", "Galana Station", 1, ""], ["validated_by", "Link", "User", 0, ""], ["is_valid", "Check", "", 1, ""], ["reason", "Small Text", "", 0, "Rejection reason"],
  ] })
  o += dt({ name: "Galana Fuel Transaction", kind: "Custom DocType (state machine)", naming: "Series <code>TXN-.########</code>", meta: "indexes: (status), (station), (creation); unique (idempotency_key)", purpose: "The core operational record of a redemption. Status changes only through <code>transition()</code>.", fields: [
    ["ticket", "Link", "Galana Fuel Ticket", 1, ""],
    ["customer", "Link", "Customer", 0, "fetch_from ticket.customer"],
    ["station", "Link", "Galana Station", 1, ""],
    ["pos_device", "Link", "Galana POS Device", 0, ""],
    ["status", "Select", "INITIATED · TICKET_VALIDATED · FUEL_AUTHORISATION_PENDING · AUTHORISED · FUELLING_IN_PROGRESS · COMPLETED · REJECTED · CANCELLED · EXPIRED · FAILED · REVERSED · PENDING_RECONCILIATION", 1, "Default INITIATED; read-only"],
    ["authorised_qty_l", "Float", "", 1, ""],
    ["dispensed_qty_l", "Float", "", 0, "Set on completion; ≤ authorised"],
    ["unit_tariff", "Currency", "", 1, "EPRA price captured at authorisation (immutable)"],
    ["total_amount", "Currency", "", 0, "round(dispensed × tariff, 2)"],
    ["failure_reason", "Small Text", "", 0, ""],
    ["idempotency_key", "Data", "", 0, "Unique; from <code>Idempotency-Key</code> header"],
    ["completed_at", "Datetime", "", 0, ""],
    ["jaguar_sync_status", "Select", "NOT_SYNCED\\nPENDING\\nSYNCED\\nFAILED", 0, "Outbound redemption confirmation state"],
    ["sales_invoice / purchase_invoice", "Link", "Sales Invoice / Purchase Invoice", 0, "Read-only ERPNext links"],
    ["events", "Table", "Galana Transaction Event", 0, "Read-only state history"],
    ["company", "Link", "Company", 1, ""],
  ], child: `<h4>Child table: Galana Transaction Event</h4>` + fieldTable([["from_status", "Select", "(transaction statuses)", 0, "Null for the creation event"], ["to_status", "Select", "(transaction statuses)", 1, ""], ["actor", "Link", "User", 0, "Null for system/job"], ["note", "Small Text", "", 0, ""], ["timestamp", "Datetime", "", 1, ""]]) })
  o += dt({ name: "Galana Transaction Reversal", kind: "Custom DocType (Workflow)", naming: "Series <code>REV-.#####</code>", meta: "workflow_state_field = status", purpose: "Maker–checker reversal of a COMPLETED transaction (US-TXN-011).", fields: [
    ["transaction", "Link", "Galana Fuel Transaction", 1, "Must be COMPLETED; only one PENDING_APPROVAL at a time"],
    ["reason", "Small Text", "", 1, ""],
    ["status", "Select", "PENDING_APPROVAL\\nAPPROVED\\nREJECTED", 1, ""],
    ["requested_by", "Link", "User", 1, ""],
    ["decided_by", "Link", "User", 0, "≠ requested_by"],
    ["decision_comment", "Small Text", "", 0, "Mandatory on reject"],
    ["decided_at", "Datetime", "", 0, ""],
    ["company", "Link", "Company", 1, ""],
  ] })
  o += dt({ name: "Galana Dealer Settlement", kind: "Custom DocType", naming: "Series <code>SET-.######</code>", meta: "unique (transaction); index (status)", purpose: "Amount owed to the dealer for one completed transaction.", fields: [
    ["transaction", "Link", "Galana Fuel Transaction", 1, "Unique"],
    ["station", "Link", "Galana Station", 1, ""],
    ["dealer", "Link", "Galana Dealer", 0, "fetch_from station.dealer"],
    ["gross_amount", "Currency", "", 1, ""],
    ["under_canopy_discount", "Currency", "", 1, "gross × under_canopy_discount_pct"],
    ["jaguar_contractual_discount", "Currency", "", 1, "gross × jaguar_discount_pct (not deducted from dealer)"],
    ["net_payable_to_dealer", "Currency", "", 1, "gross − under_canopy_discount"],
    ["status", "Select", "PENDING\\nSETTLED\\nREVERSED", 1, "Default PENDING"],
    ["purchase_invoice / payment_entry", "Link", "Purchase Invoice / Payment Entry", 0, "Read-only"],
    ["settled_by / settled_at", "Link / Datetime", "User", 0, ""],
    ["company", "Link", "Company", 1, ""],
  ] })
  o += dt({ name: "Galana Credit Note", kind: "Custom DocType (Workflow)", naming: "Series <code>CN-.######</code>", meta: "workflow_state_field = status", purpose: "Discount credit notes to Jaguar, raised automatically on completion (UNDER_CANOPY, CONTRACTUAL) or manually (MANUAL). Discounts are settled separately from the wallet.", fields: [
    ["customer", "Link", "Customer", 1, ""],
    ["settlement", "Link", "Galana Dealer Settlement", 0, ""],
    ["amount", "Currency", "", 1, "&gt; 0"],
    ["type", "Select", "MANUAL\\nUNDER_CANOPY\\nCONTRACTUAL", 1, ""],
    ["reason", "Small Text", "", 0, ""],
    ["reference", "Data", "", 0, "Usually the transaction reference"],
    ["status", "Select", "PENDING\\nAPPROVED\\nREJECTED", 1, ""],
    ["maker", "Link", "User", 0, "Empty for auto-generated notes (‘System (auto)’)"],
    ["checker / checker_comment / decided_at", "Link / Small Text / Datetime", "User", 0, ""],
    ["sales_invoice_return", "Link", "Sales Invoice", 0, "Created on approval"],
    ["company", "Link", "Company", 1, ""],
  ] })
  o += dt({ name: "Galana Wallet Adjustment", kind: "Custom DocType (Workflow)", naming: "Series <code>ADJ-.#####</code>", meta: "workflow_state_field = status", purpose: "Manual correction to the wallet with maker–checker approval.", fields: [
    ["wallet", "Link", "Galana Fuel Wallet", 1, ""],
    ["direction", "Select", "CREDIT\\nDEBIT", 1, ""],
    ["amount", "Currency", "", 1, "&gt; 0; DEBIT must not exceed balance"],
    ["reason", "Small Text", "", 1, "≥ 5 characters"],
    ["status", "Select", "PENDING_APPROVAL\\nAPPROVED\\nREJECTED", 1, ""],
    ["maker", "Link", "User", 1, ""],
    ["checker / checker_comment / decided_at", "Link / Small Text / Datetime", "User", 0, ""],
    ["journal_entry", "Link", "Journal Entry", 0, "Read-only"],
    ["company", "Link", "Company", 1, ""],
  ] })
  o += dt({ name: "Galana Reconciliation Record", kind: "Custom DocType", naming: "Series <code>REC-.######</code>", meta: "index (status)", purpose: "Result of one three-level check (ticket / transaction / financial).", fields: [
    ["level", "Select", "TICKET\\nTRANSACTION\\nFINANCIAL", 1, ""],
    ["transaction", "Link", "Galana Fuel Transaction", 0, ""],
    ["status", "Select", "MATCHED\\nEXCEPTION\\nRESOLVED", 1, ""],
    ["subject", "Data", "", 0, "Human label, e.g. ‘TXN-001200 wallet debit’"],
    ["expected / actual", "Small Text", "", 0, ""],
    ["details", "JSON", "", 0, "Machine-readable comparison"],
    ["resolution_notes", "Small Text", "", 0, "Required to resolve (≥ 5 chars)"],
    ["resolved_by / resolved_at", "Link / Datetime", "User", 0, ""],
    ["run_id", "Data", "", 0, "Groups records of one run"],
    ["company", "Link", "Company", 1, ""],
  ] })
  o += dt({ name: "Galana Exception Item", kind: "Custom DocType", naming: "Series <code>EXC-.######</code>", meta: "index (status)", purpose: "Work queue of failed, reversed and ambiguous transactions (‘Failed Transactions’ page).", fields: [
    ["reconciliation_record", "Link", "Galana Reconciliation Record", 0, "Unique when present"],
    ["transaction", "Link", "Galana Fuel Transaction", 0, ""],
    ["reason", "Data", "", 1, "e.g. ‘Insufficient Balance’, ‘Stale transaction’"],
    ["status", "Select", "OPEN\\nIN_PROGRESS\\nRESOLVED", 1, ""],
    ["resolution_notes", "Small Text", "", 0, ""],
    ["resolved_by / resolved_at", "Link / Datetime", "User", 0, ""],
    ["company", "Link", "Company", 1, ""],
  ] })
  o += dt({ name: "Galana Audit Log", kind: "Custom DocType (immutable)", naming: "Series <code>AUD-.##########</code>", meta: "insert-only; indexes: (entity_type, entity_id), (user), (creation)", purpose: "System-wide audit trail (US-AUD-*): who did what, to which record, with old/new values, IP, device and outcome — including failed and denied attempts.", fields: [
    ["user", "Link", "User", 0, "Null for system jobs"],
    ["role", "Select", "(portal roles)", 0, "Highest-privilege portal role of the actor at that time"],
    ["action", "Data", "", 1, "UPPER_SNAKE, e.g. WALLET_TOPUP_APPROVED"],
    ["entity_type", "Data", "", 1, "DocType short name: Station, Ticket, Transaction, WalletTopUpRequest, …"],
    ["entity_id", "Data", "", 0, "Document name"],
    ["old_values / new_values", "JSON", "", 0, "Redacted of secrets"],
    ["ip_address", "Data", "", 0, "From <code>frappe.local.request_ip</code>"],
    ["device", "Small Text", "", 0, "User agent / POS device id"],
    ["result", "Select", "SUCCESS\\nFAILURE", 1, ""],
    ["failure_reason", "Small Text", "", 0, ""],
    ["company", "Link", "Company", 1, ""],
  ] })
  o += dt({ name: "Galana Integration Log", kind: "Custom DocType", naming: "Series <code>INT-.########</code>", meta: "indexes: (system, creation), (success); retention 90 days (Log Settings)", purpose: "One row per outbound/inbound integration call for support and retries.", fields: [
    ["system", "Select", "JAGUAR\\nJPL_OMC\\nPOS", 1, ""],
    ["direction", "Select", "OUTBOUND\\nINBOUND", 1, ""],
    ["endpoint / method", "Data", "", 1, ""],
    ["reference_doctype / reference_name", "Link / Dynamic Link", "DocType", 0, "Record the call relates to"],
    ["request_body / response_body", "JSON", "", 0, "Secrets redacted"],
    ["http_status", "Int", "", 0, ""],
    ["success", "Check", "", 0, ""],
    ["error", "Small Text", "", 0, ""],
    ["duration_ms", "Int", "", 0, ""],
    ["attempt / next_retry_at", "Int / Datetime", "", 0, ""],
  ] })

  o += h2("Workflows")
  o += p("Approvals use the Frappe <b>Workflow</b> engine with <code>workflow_state_field = status</code>. All four workflows share the same guard conditions, implemented as transition <i>Conditions</i> plus a server-side re-check in <code>before_save</code> (defence in depth).")
  o += table(["Workflow (DocType)", "State → Action → Next state", "Allowed role", "Condition / effect"], [
    ["Top Up Request Approval<br/>(Galana Top Up Request)", "PENDING_APPROVAL → Approve → APPROVED<br/>PENDING_APPROVAL → Reject → REJECTED", "Galana Finance Checker", "<code>doc.maker != frappe.session.user</code>. On Approve: post wallet ledger credit (gross amount), create Payment Entry, receipt fields. Reject needs comment."],
    ["Credit Note Approval<br/>(Galana Credit Note)", "PENDING → Approve → APPROVED<br/>PENDING → Reject → REJECTED", "Galana Finance Checker", "<code>doc.maker != session.user</code> (auto-generated notes have no maker — any checker may approve). On Approve: create return Sales Invoice."],
    ["Adjustment Approval<br/>(Galana Wallet Adjustment)", "PENDING_APPROVAL → Approve → APPROVED<br/>PENDING_APPROVAL → Reject → REJECTED", "Galana Finance Checker", "<code>doc.maker != session.user</code>. On Approve: ledger entry (DEBIT must not overdraw) + Journal Entry."],
    ["Reversal Approval<br/>(Galana Transaction Reversal)", "PENDING_APPROVAL → Approve → APPROVED<br/>PENDING_APPROVAL → Reject → REJECTED", "Galana Finance Checker", "<code>doc.requested_by != session.user</code>. On Approve: reverse transaction (§7.12 REV-04)."],
  ])
  o += h2("DocType permissions (Role Permission Manager)")
  o += p("Legend: <b>R</b> read · <b>C</b> create · <b>W</b> write (limited by workflow/state) · <b>—</b> no access. System-driven DocTypes (Transaction, Ledger, Settlement, Audit) are <b>never writable through the UI</b>: only the API/service layer modifies them (<code>ignore_permissions</code> inside controlled code paths after explicit checks).")
  const has = (r, perms) => perms.some((p) => ROLE_PERMISSIONS[r].includes(p))
  const RULES = [
    ["Galana Station", ["stations:monitor", "stations:manage"], ["stations:manage"], [], [], ""],
    ["Galana Dealer", ["stations:monitor", "dealers:manage"], ["dealers:manage"], [], [], ""],
    ["Galana POS Device / Approved Software Version", ["stations:monitor", "pos-devices:manage"], ["pos-devices:manage"], [], [], ""],
    ["Item Price (EPRA)", ["stations:monitor", "epra-prices:manage"], ["epra-prices:manage"], [], [], ""],
    ["Galana Fuel Ticket / Ticket Validation", ["tickets:monitor"], [], [], [], ""],
    ["Galana Fuel Transaction", ["transactions:view-all", "transactions:view-station"], [], [], [], "station"],
    ["Galana Fuel Wallet / Ledger Entry", ["wallet:view", "reports:jaguar"], [], [], [], "own"],
    ["Galana Top Up Request", ["wallet:view"], [], ["wallet:topup:create"], ["wallet:topup:approve"], ""],
    ["Galana Wallet Adjustment", ["adjustments:view", "adjustments:create", "adjustments:approve"], [], ["adjustments:create"], ["adjustments:approve"], ""],
    ["Galana Credit Note", ["credit-notes:view", "credit-notes:manage", "credit-notes:approve"], [], ["credit-notes:manage"], ["credit-notes:approve"], ""],
    ["Galana Transaction Reversal", ["reversals:view", "reversals:request", "reversals:approve"], [], ["reversals:request"], ["reversals:approve"], ""],
    ["Galana Dealer Settlement", ["settlements:manage", "settlements:view", "reports:dealer"], ["settlements:manage"], [], [], "station"],
    ["Galana Reconciliation Record", ["reconciliation:view", "reconciliation:manage"], ["reconciliation:manage"], [], [], ""],
    ["Galana Exception Item", ["exceptions:view", "exceptions:resolve", "transactions:view-station"], ["exceptions:resolve"], [], [], "station"],
    ["Galana Audit Log", ["audit-log:view"], [], [], [], ""],
    ["Galana Portal Settings", ["settings:manage"], ["settings:manage"], [], [], ""],
    ["User / Role / User Permission", ["users:manage"], ["users:manage"], [], [], ""],
  ]
  const cell = (r, [, read, write, create, approve, scope]) => {
    if (!has(r, read)) return "—"
    const out = ["R"]
    if (has(r, create)) out.push("C")
    if (has(r, write)) out.push("W")
    if (has(r, approve)) out.push("W (approve)")
    let t = out.join(" ")
    if (scope === "station" && r === "STATION_DEALER_MANAGER") t += " (own station)"
    if (scope === "own" && r === "JAGUAR_CUSTOMER") t += " (own)"
    return t
  }
  const short = { SYSTEM_ADMIN: "Admin", FINANCE_MAKER: "Fin. Maker", FINANCE_CHECKER: "Fin. Checker", OPS_FUEL_CARD: "Ops", STATION_DEALER_MANAGER: "Station Mgr", JAGUAR_CUSTOMER: "Jaguar", INTERNAL_AUDITOR: "Auditor" }
  o += table(["DocType", ...ROLES.map((r) => short[r])], RULES.map((rule) => [rule[0], ...ROLES.map((r) => cell(r, rule))]), { cls: "matrix" })
  o += note("This matrix is <b>generated from the dashboard’s permission map</b> (<code>src/lib/rbac/roles.ts</code>), so it reflects exactly what each role can see today. Station-manager and Jaguar access is additionally row-scoped (§3.3–3.4).", "info")
  o += h2("Naming series and indexes")
  o += table(["DocType", "Naming", "Extra DB indexes (<code>search_index</code> / composite)"], [
    ["Galana Station", "field:station_code", "status; (region, county)"],
    ["Galana Fuel Transaction", "TXN-.########", "status; station; creation; idempotency_key (unique); (station, creation)"],
    ["Galana Fuel Ticket", "field:ticket_no", "status; expires_at; customer"],
    ["Galana Wallet Ledger Entry", "LED-.########", "(wallet, posting_datetime)"],
    ["Galana Dealer Settlement", "SET-.######", "status; station; transaction (unique)"],
    ["Galana Audit Log", "AUD-.##########", "(entity_type, entity_id); user; creation"],
    ["Galana Top Up Request / Credit Note / Adjustment / Reversal", "TUP-/CN-/ADJ-/REV-", "status; creation"],
  ])
  return o
}
